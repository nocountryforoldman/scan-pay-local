// 本地版：反馈相关接口改为本地空响应，避免联网失败
async function __localFetch() {
  return {
    ok: true,
    status: 200,
    json: async () => ({ code: 200, data: { count: 0, list: [], url: 'local://preview' } })
  };
}
import { authService } from '../services/auth.js';
import { showAuthModal } from './auth.js';
import { showToast, showSuccessToast } from '../utils/toast.js?v=1';

// 功能分类配置
const CATEGORIES = [
  { value: 'wechat_chat', label: '微信对话生成器' },
  { value: 'wechat_transfer_bill', label: '微信转账账单详情生成器' },
  { value: 'wechat_scan_pay', label: '微信扫码账单生成器' },
  { value: 'wechat_transfer_success', label: '微信转账成功生成器' },
  { value: 'wechat_balance', label: '微信我的零钱生成器' },
  { value: 'other', label: '其它' }
];

// 反馈图片上传约束（与服务端保持一致）：最多 3 张、单张 ≤ 20MB、仅图片类型。
const MAX_IMAGES = 3;
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const UPLOAD_PATH = '/api/help/feedback/upload';

// 根据当前页面自动选中分类
function getSelectedCategory() {
  const path = window.location.pathname;
  if (path.includes('/wx/chat.html')) return 'wechat_chat';
  if (path.includes('/wx/transfer-bill.html')) return 'wechat_transfer_bill';
  if (path.includes('/wx/scan-pay.html')) return 'wechat_scan_pay';
  if (path.includes('/wx/transfer-success.html')) return 'wechat_transfer_success';
  if (path.includes('/wx/balance.html')) return 'wechat_balance';
  return 'other';
}

// 全局暴露关闭函数
export function closeFeedbackModal() {
  const modal = document.querySelector('.feedback-modal');
  if (modal) {
    modal.remove();
  }
}

// 显示反馈弹窗（需登录，未登录则先弹登录窗口）
export function showFeedbackModal(onSuccess) {
  // 防止重复打开
  if (document.querySelector('.feedback-modal') || document.querySelector('.auth-modal')) return;

  // 未登录则先弹登录窗口，登录成功后再打开反馈
  if (!authService.getToken()) {
    showAuthModal(() => showFeedbackModal(onSuccess));
    return;
  }

  const selectedCategory = getSelectedCategory();
  const currentUser = authService.getCurrentUser();
  const username = currentUser ? (currentUser.username || '已登录用户') : '';

  const modal = document.createElement('div');
  modal.className = 'auth-modal feedback-modal';
  modal.innerHTML = `
    <div class="auth-modal-content">
      <div class="auth-modal-header">
        <h3>建议反馈</h3>
        <button class="auth-modal-close">×</button>
      </div>
      <div class="auth-modal-body">
        <div class="profile-field">
          <label for="feedback-category">功能分类 <span style="color:#ff4d4f">*</span></label>
          <select id="feedback-category" class="auth-form-input" required>
            ${CATEGORIES.map(cat => `<option value="${cat.value}" ${cat.value === selectedCategory ? 'selected' : ''}>${cat.label}</option>`).join('')}
          </select>
        </div>
        
        <div class="profile-field">
          <label for="feedback-content">反馈内容 <span style="color:#ff4d4f">*</span></label>
          <textarea id="feedback-content" class="auth-form-textarea" placeholder="请输入您的建议或反馈（最多 500 字）" maxlength="500" required></textarea>
        </div>
        
        <div class="profile-field">
          <label for="feedback-contact">联系方式 <span style="color:rgba(0,0,0,0.25)">(选填)</span></label>
          <input type="text" id="feedback-contact" class="auth-form-input" placeholder="请输入您的联系方式（可选）" maxlength="100" />
        </div>

        <div class="profile-field">
          <label>图片 <span style="color:rgba(0,0,0,0.25)">(选填，最多 3 张，单张 ≤ 20MB)</span></label>
          <div class="feedback-image-uploader">
            <div class="feedback-image-list" id="feedback-image-list"></div>
            <button type="button" class="feedback-image-add" id="feedback-image-add">
              <span class="feedback-image-add-icon">+</span>
              <span>上传图片</span>
            </button>
          </div>
          <input type="file" id="feedback-image-input" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden />
        </div>
      </div>
      
      <div class="feedback-my-entry">
        <button id="my-feedback-btn" class="auth-submit-btn" style="background:#fff;color:#1677ff;border:1px solid #1677ff;">我的反馈<span id="my-feedback-badge" class="my-fb-badge" style="display:none;"></span></button>
      </div>
      <div class="profile-modal-actions">
        <button id="cancel-feedback-btn" class="auth-submit-btn" style="background:#fff;color:#000;border:1px solid #d9d9d9;">取消</button>
        <button id="submit-feedback-btn" class="auth-submit-btn">提交</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // 关闭按钮与空白区域点击
  const closeBtn = modal.querySelector('.auth-modal-close');
  closeBtn.addEventListener('click', () => closeFeedbackModal());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeFeedbackModal();
  });

  // 提交按钮
  const submitBtn = modal.querySelector('#submit-feedback-btn');
  const contentInput = modal.querySelector('#feedback-content');
  const categoryInput = modal.querySelector('#feedback-category');
  const contactInput = modal.querySelector('#feedback-contact');

  // ===== 图片上传（选填，最多 3 张，单张 ≤ 20MB）=====
  const imageListEl = modal.querySelector('#feedback-image-list');
  const imageAddBtn = modal.querySelector('#feedback-image-add');
  const imageInput = modal.querySelector('#feedback-image-input');
  let uploadedImages = []; // 已上传图片的项目内相对 URL（/upload/feedback/...）
  let uploading = false;   // 上传进行中标志，避免并发选择

  // 上传单张图片，返回服务端给出的相对 URL；失败抛出带文案的 Error。
  async function uploadOne(file) {
    const form = new FormData();
    form.append('file', file);
    const res = await __localFetch(UPLOAD_PATH, { method: 'POST', body: form });
    const result = await res.json().catch(() => null);
    if (!result || result.code !== 200 || !result.data || !result.data.url) {
      throw new Error((result && result.msg) || '图片上传失败');
    }
    return result.data.url;
  }

  // 校验单张图片的类型与大小，返回错误文案（null 表示通过）。
  function validateImage(file) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return '仅支持 PNG / JPEG / WEBP / GIF 格式';
    if (file.size > MAX_IMAGE_SIZE) return '单张图片不能超过 20MB';
    return null;
  }

  // 渲染缩略图列表，并据「已上传数量 + 上传中标志」统一同步上传按钮的显隐与禁用态。
  function renderImages() {
    imageListEl.innerHTML = uploadedImages.map((url, idx) => (
      '<div class="feedback-image-item">' +
        '<img src="' + url + '" alt="反馈图片' + (idx + 1) + '">' +
        '<button type="button" class="feedback-image-remove" data-index="' + idx + '">×</button>' +
      '</div>'
    )).join('');
    const full = uploadedImages.length >= MAX_IMAGES;
    imageAddBtn.style.display = full ? 'none' : '';
    imageAddBtn.disabled = full || uploading; // 满 3 张或上传中禁用；删除后未满则恢复可点
    imageListEl.querySelectorAll('.feedback-image-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.dataset.index, 10);
        if (!Number.isNaN(i)) {
          uploadedImages.splice(i, 1);
          renderImages();
        }
      });
    });
  }

  imageAddBtn.addEventListener('click', () => {
    if (!uploading && uploadedImages.length < MAX_IMAGES) imageInput.click();
  });

  imageInput.addEventListener('change', async () => {
    const files = Array.from(imageInput.files || []);
    imageInput.value = ''; // 清空以便重复选择同一文件
    if (!files.length) return;
    uploading = true;
    renderImages(); // 上传中：禁用上传按钮
    try {
      for (const file of files) {
        if (uploadedImages.length >= MAX_IMAGES) {
          showToast('最多只能上传 ' + MAX_IMAGES + ' 张图片');
          break;
        }
        const verr = validateImage(file);
        if (verr) { showToast(verr); continue; }
        try {
          const url = await uploadOne(file);
          uploadedImages.push(url);
          renderImages();
        } catch (e) {
          showToast(e.message || '图片上传失败');
        }
      }
    } finally {
      uploading = false;
      renderImages(); // 上传结束：按最终数量恢复按钮（未满 3 张则可点）
    }
  });

  submitBtn.addEventListener('click', async () => {
      const content = contentInput.value.trim();
      const category = categoryInput.value;
      const contact = contactInput.value.trim();
  
      if (!content) {
        showToast('请输入反馈内容');
        return;
      }
  
      if (content.length > 500) {
        showToast('反馈内容不能超过 500 字');
        return;
      }
  
      submitBtn.disabled = true;
      submitBtn.textContent = '提交中...';
  
      try {
        const requestBody = {
          category: category,
          content: content
        };
        
        // 如果有联系方式，添加到请求体
        if (contact) {
          requestBody.contact = contact;
        }

        // 附带已上传图片的相对 URL（选填）
        if (uploadedImages.length) {
          requestBody.images = uploadedImages;
        }
  
        // 已登录则带上 token：服务端 OptionalAuth 解析出 user_id 一并入库（游客不带，user_id=0）
        const headers = { 'Content-Type': 'application/json' };
        const token = authService.getToken();
        if (token) headers['Authorization'] = 'Bearer ' + token;

        const response = await __localFetch('/api/help/feedback', {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody)
        });
  
        const result = await response.json();
  
        if (result.code === 200) {
          showSuccessToast('提交成功！感谢您的反馈');
          closeFeedbackModal();
          if (onSuccess) onSuccess();
        } else {
          showToast(result.msg || '提交失败');
        }
      } catch (err) {
        showToast('提交失败：' + err.message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '提交';
      }
    });
  
  // 取消按钮
  modal.querySelector('#cancel-feedback-btn').addEventListener('click', closeFeedbackModal);

  // 我的反馈按钮：关闭提交弹窗并打开反馈历史列表
  modal.querySelector('#my-feedback-btn').addEventListener('click', () => {
    closeFeedbackModal();
    showMyFeedbackModal();
  });

  // 弹窗打开后拉取未读数，在「我的反馈」按钮上体现未读条数
  fetchUnreadCount().then((count) => {
    const badge = modal.querySelector('#my-feedback-badge');
    if (!badge) return;
    if (count > 0) {
      badge.textContent = badgeText(count);
      badge.style.display = '';
    } else {
      badge.style.display = 'none';
    }
  });
}

// 转义 HTML，防止反馈内容/回复注入。
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// 带 token 的 GET/POST 封装。
async function authFetch(url, options) {
  const headers = Object.assign({}, (options && options.headers) || {});
  const token = authService.getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (options && options.body) headers['Content-Type'] = 'application/json';
  const resp = await __localFetch(url, Object.assign({}, options, { headers }));
  return resp.json();
}

// 拉取当前登录用户的未读管理员回复总数（未登录或失败返回 0）。
async function fetchUnreadCount() {
  if (!authService.getToken()) return 0;
  try {
    const result = await authFetch('/api/help/feedback/unread');
    return (result && result.code === 200 && result.data) ? (result.data.count || 0) : 0;
  } catch (e) {
    return 0;
  }
}

// 徒标文案：超过 99 显示 99+。
function badgeText(count) {
  return count > 99 ? '99+' : String(count);
}

// 刷新顶部导航「建议反馈」按钮的未读徒标：定位到文字右上角，显示未读条数。
export async function refreshUnreadBadge() {
  const btn = document.querySelector('#feedback-btn');
  if (!btn) return;
  if (!authService.getToken()) {
    const badge = btn.querySelector('.feedback-badge');
    if (badge) badge.remove();
    return;
  }
  const count = await fetchUnreadCount();
  // 把按钮文字包一层 label，徒标相对 label 定位，才能落在「文字」右上角而非整个按钮边缘。
  let label = btn.querySelector('.feedback-btn-label');
  if (!label) {
    label = document.createElement('span');
    label.className = 'feedback-btn-label';
    label.textContent = btn.textContent.trim();
    btn.textContent = '';
    btn.appendChild(label);
  }
  let badge = label.querySelector('.feedback-badge');
  if (count > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'feedback-badge';
      label.appendChild(badge);
    }
    badge.textContent = badgeText(count);
  } else if (badge) {
    badge.remove();
  }
}

// 关闭「我的反馈」弹窗。
export function closeMyFeedbackModal() {
  const modal = document.querySelector('.my-feedback-modal');
  if (modal) modal.remove();
}

// 显示「我的反馈」弹窗：反馈列表 → 点击某条展开对话线程并可回复。
export function showMyFeedbackModal() {
  if (document.querySelector('.my-feedback-modal')) return;
  if (!authService.getToken()) {
    showAuthModal(() => showMyFeedbackModal());
    return;
  }

  const modal = document.createElement('div');
  modal.className = 'auth-modal my-feedback-modal';
  modal.innerHTML = `
    <div class="auth-modal-content">
      <div class="auth-modal-header">
        <h3 id="my-feedback-title">我的反馈</h3>
        <button class="auth-modal-close">×</button>
      </div>
      <div class="auth-modal-body" style="max-height:60vh;overflow-y:auto;">
        <div id="my-feedback-list" class="my-feedback-list">加载中…</div>
      </div>
      <div class="profile-modal-actions">
        <button id="my-feedback-footer-btn" class="auth-submit-btn">新增反馈</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelector('.auth-modal-close').addEventListener('click', closeMyFeedbackModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeMyFeedbackModal(); });

  // 底部按钮：列表视图→新增反馈（打开提交弹窗）；线程视图→返回列表。
  modal.querySelector('#my-feedback-footer-btn').addEventListener('click', () => {
    if (modal.dataset.view === 'thread') {
      loadMyFeedbackList(modal);
    } else {
      closeMyFeedbackModal();
      showFeedbackModal();
    }
  });

  loadMyFeedbackList(modal);
}

// 切换列表/线程视图：同步更新弹窗标题与底部按钮文案。
function setMyFeedbackView(modal, view) {
  modal.dataset.view = view;
  const title = modal.querySelector('#my-feedback-title');
  const footerBtn = modal.querySelector('#my-feedback-footer-btn');
  if (view === 'thread') {
    if (title) title.textContent = '互动回复';
    if (footerBtn) footerBtn.textContent = '返回列表';
  } else {
    if (title) title.textContent = '我的反馈';
    if (footerBtn) footerBtn.textContent = '新增反馈';
  }
}

// 拉取并渲染我的反馈列表。
async function loadMyFeedbackList(modal) {
  setMyFeedbackView(modal, 'list');
  const listEl = modal.querySelector('#my-feedback-list');
  try {
    const result = await authFetch('/api/help/feedback/mine?page=1&limit=50');
    if (result.code !== 200) {
      listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">' + esc(result.msg || '加载失败') + '</div>';
      return;
    }
    const items = (result.data && result.data.list) || [];
    if (!items.length) {
      listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">暂无反馈记录</div>';
      return;
    }
    listEl.innerHTML = items.map((it) => {
      const cat = (CATEGORIES.find((c) => c.value === it.category) || { label: '其它' }).label;
      const unread = it.unread > 0 ? '<span class="my-fb-unread">' + it.unread + ' 条新回复</span>' : '';
      return '<div class="my-feedback-item" data-id="' + it.id + '">' +
        '<div class="my-feedback-item-head">' +
          '<span class="my-feedback-cat">' + esc(cat) + '</span>' +
          '<span class="my-feedback-status status-' + esc(it.status) + '">' + esc(statusLabel(it.status)) + '</span>' +
        '</div>' +
        '<div class="my-feedback-content">' + esc(it.content) + '</div>' +
        '<div class="my-feedback-item-foot">' +
          '<span class="my-feedback-time">' + esc(it.created_at) + '</span>' + unread +
        '</div>' +
      '</div>';
    }).join('');

    listEl.querySelectorAll('.my-feedback-item').forEach((el) => {
      el.addEventListener('click', () => openThread(modal, el.dataset.id));
    });
  } catch (err) {
    listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">加载失败：' + esc(err.message) + '</div>';
  }
}

function statusLabel(status) {
  switch (status) {
    case 'processed': return '已处理';
    case 'planning': return '规划中';
    default: return '待处理';
  }
}

// 打开某条反馈的对话线程（同时标记已读），支持继续回复。
async function openThread(modal, feedbackID) {
  const listEl = modal.querySelector('#my-feedback-list');
  listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">加载中…</div>';
  try {
    const result = await authFetch('/api/help/feedback/' + feedbackID);
    if (result.code !== 200 || !result.data) {
      listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">' + esc(result.msg || '加载失败') + '</div>';
      return;
    }
    const thread = result.data;
    const cat = (CATEGORIES.find((c) => c.value === thread.category) || { label: '其它' }).label;
    setMyFeedbackView(modal, 'thread');
    let html = '<div class="my-thread">';
    html += '<div class="my-thread-origin">' +
      '<div class="my-feedback-item-head"><span class="my-feedback-cat">' + esc(cat) + '</span>' +
      '<span class="my-feedback-status status-' + esc(thread.status) + '">' + esc(statusLabel(thread.status)) + '</span></div>' +
      '<div class="my-feedback-content">' + esc(thread.content) + '</div></div>';
    html += '<div class="my-thread-replies">';
    (thread.replies || []).forEach((r) => {
      const mine = r.role === 'user';
      html += '<div class="my-thread-msg ' + (mine ? 'mine' : 'other') + '">' +
        '<div class="my-thread-bubble">' + esc(r.content) + '</div>' +
        '<div class="my-thread-meta">' + (mine ? '我' : '客服') + ' · ' + esc(r.created_at) + '</div>' +
      '</div>';
    });
    if (!(thread.replies || []).length) {
      html += '<div style="color:#bbb;text-align:center;padding:12px;font-size:12px;">暂无回复</div>';
    }
    html += '</div>';
    html += '<div class="my-thread-input">' +
      '<textarea id="my-reply-input" maxlength="500" placeholder="输入回复内容（最多 500 字）"></textarea>' +
      '<button type="button" id="my-reply-send">发送</button></div>';
    html += '</div>';
    listEl.innerHTML = html;

    // 已读后刷新红点
    refreshUnreadBadge();

    const sendBtn = listEl.querySelector('#my-reply-send');
    const input = listEl.querySelector('#my-reply-input');
    sendBtn.addEventListener('click', async () => {
      const content = (input.value || '').trim();
      if (!content) { showToast('请输入回复内容'); return; }
      sendBtn.disabled = true;
      try {
        const res = await authFetch('/api/help/feedback/' + feedbackID + '/reply', {
          method: 'POST',
          body: JSON.stringify({ content })
        });
        if (res.code === 200) {
          openThread(modal, feedbackID);
        } else {
          showToast(res.msg || '回复失败');
          sendBtn.disabled = false;
        }
      } catch (err) {
        showToast('回复失败：' + err.message);
        sendBtn.disabled = false;
      }
    });
  } catch (err) {
    listEl.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">加载失败：' + esc(err.message) + '</div>';
  }
}
