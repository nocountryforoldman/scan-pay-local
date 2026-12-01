import { authService } from '../services/auth.js';
import { showToast, showSuccessToast } from '../utils/toast.js?v=1';

// 后端错误键 → 用户友好提示（后端 msg 为错误键，不直接展示）
const ERROR_MESSAGES = {
  invalid_credentials: '用户名或密码错误',
  username_exists: '用户名已存在，请换一个',
  invalid_request_params: '输入不合法，请检查后重试',
  invalid_password_format: '密码格式不正确（需 6~20 位）',
  auth_token_required: '请先登录',
  auth_token_expired: '登录已过期，请重新登录',
  auth_token_invalid: '登录已过期，请重新登录',
  user_not_found: '用户不存在',
};

// 将后端响应转换为可展示的提示文案
function friendlyErrorMsg(result, fallback) {
  if (result && result.msg) return ERROR_MESSAGES[result.msg] || fallback || result.msg;
  return fallback || '操作失败';
}

// 登录/注册成功提示：先弹 toast，延迟 2 秒再刷新页面更新全局状态
function showAuthSuccessToast(msg) {
  showSuccessToast(msg, 2000);
  setTimeout(() => location.reload(), 2000);
}

// 通用确认弹窗：复用 .auth-modal 样式，替代原生 confirm
function showConfirmModal(message, onConfirm) {
  if (document.querySelector('.confirm-modal')) return;

  const modal = document.createElement('div');
  modal.className = 'auth-modal confirm-modal';
  modal.innerHTML = `
    <div class="auth-modal-content">
      <button class="auth-modal-close">×</button>
      <h2 class="auth-modal-title">提示</h2>
      <p style="margin: 4px 0 20px; color: rgba(0,0,0,0.65); font-size: 14px; text-align: center;">${message}</p>
      <div class="profile-modal-actions">
        <button class="auth-submit-btn confirm-cancel-btn" style="background:#fff;color:#000;border:1px solid #d9d9d9;">取消</button>
        <button class="auth-submit-btn confirm-ok-btn">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  modal.querySelector('.auth-modal-close').addEventListener('click', close);
  modal.querySelector('.confirm-cancel-btn').addEventListener('click', close);
  modal.querySelector('.confirm-ok-btn').addEventListener('click', () => { close(); onConfirm(); });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
}

// 全局回调函数
let onProfileUpdate = null;
let onLogout = null;

/**
 * 显示登录/注册弹窗
 */
export function showAuthModal(onSuccess) {
  // 已有弹窗时不重复创建，避免连续点击叠加多个实例
  if (document.querySelector('.auth-modal')) return;

  const modal = document.createElement('div');
  modal.className = 'auth-modal';
  modal.innerHTML = `
    <div class="auth-modal-content">
      <button class="auth-modal-close">×</button>
      <h2 class="auth-modal-title">登录 / 注册</h2>
      
      <div class="auth-tabs">
        <div class="auth-tab active" data-type="login">登录</div>
        <div class="auth-tab" data-type="register">注册</div>
      </div>
      
      <!-- 登录表单 -->
      <form id="login-form" class="auth-form">
        <div class="auth-form-group">
          <label>用户名</label>
          <input type="text" name="username" class="auth-form-input" required />
        </div>
        <div class="auth-form-group">
          <label>密码</label>
          <input type="password" name="password" class="auth-form-input" required />
        </div>
        <button type="submit" class="auth-submit-btn">登录</button>
      </form>
      
      <!-- 注册表单 -->
      <form id="register-form" class="auth-form" style="display:none;">
        <div class="auth-form-group">
          <label>用户名</label>
          <input type="text" name="username" class="auth-form-input" required minlength="3" maxlength="50" />
        </div>
        <div class="auth-form-group">
          <label>密码（6~20 位）</label>
          <input type="password" name="password" class="auth-form-input" required minlength="6" maxlength="20" />
        </div>
        <div class="auth-form-group">
          <label>昵称</label>
          <input type="text" name="nickname" class="auth-form-input" required maxlength="100" />
        </div>
        <button type="submit" class="auth-submit-btn">注册</button>
      </form>
      
      <!-- 游客模式 -->
      <div class="guest-mode-section">
        <button id="guest-login-btn" class="guest-mode-btn">游客模式</button>
        <p style="margin-top: 8px; font-size: 12px; color: rgba(0,0,0,0.45);">
          自动生成账号密码，可在个人中心查看修改
        </p>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('.auth-modal-close');
  const tabs = modal.querySelectorAll('.auth-tab');
  const loginForm = modal.querySelector('#login-form');
  const registerForm = modal.querySelector('#register-form');
  const guestBtn = modal.querySelector('#guest-login-btn');

  // 切换标签页
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const type = tab.dataset.type;
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      if (type === 'login') {
        loginForm.style.display = 'block';
        registerForm.style.display = 'none';
      } else {
        loginForm.style.display = 'none';
        registerForm.style.display = 'block';
      }
    });
  });

  // 关闭弹窗
  function closeModal() {
    modal.remove();
  }

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // 登录提交
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(loginForm);
    const data = Object.fromEntries(formData);
    
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = '登录中...';

    try {
      const result = await authService.login(data.username, data.password);
      if (result.code === 200) {
        authService.saveAuth(result.data.user, result.data.token);
        closeModal();
        if (onSuccess) onSuccess(result.data.user);
        showAuthSuccessToast('登录成功');
      } else {
        showToast(friendlyErrorMsg(result, '登录失败'));
      }
    } catch (err) {
      showToast('登录失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '登录';
    }
  });

  // 注册提交
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(registerForm);
    const data = Object.fromEntries(formData);
    
    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = '注册中...';

    try {
      const result = await authService.register(data.username, data.password, data.nickname);
      if (result.code === 200) {
        authService.saveAuth(result.data.user, result.data.token);
        closeModal();
        if (onSuccess) onSuccess(result.data.user);
        showAuthSuccessToast('注册成功');
      } else {
        showToast(friendlyErrorMsg(result, '注册失败'));
      }
    } catch (err) {
      showToast('注册失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '注册';
    }
  });

  // 游客登录
  guestBtn.addEventListener('click', async () => {
    const btn = guestBtn;
    btn.disabled = true;
    btn.textContent = '生成中...';

    try {
      const result = await authService.guestLogin();
      if (result.code === 200) {
        authService.saveAuth(result.data.user, result.data.token);
        closeModal();
        if (onSuccess) onSuccess(result.data.user);
        showAuthSuccessToast('登录成功');
      } else {
        showToast(friendlyErrorMsg(result, '游客登录失败'));
      }
    } catch (err) {
      showToast('游客登录失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '游客模式';
    }
  });
}

/**
 * 显示用户信息编辑弹窗
 */
export function showProfileModal(user, onProfileUpdateCallback, onLogoutCallback) {
  // 已有弹窗时不重复创建
  if (document.querySelector('.auth-modal')) return;

  onProfileUpdate = onProfileUpdateCallback;
  onLogout = onLogoutCallback;

  // 游客账号后端返回明文密码，可直接展示与修改；注册用户仅可设置新密码
  const isGuest = !!user.is_guest;
  const passwordType = isGuest ? 'text' : 'password';
  const passwordValue = isGuest ? (user.password || '') : '';
  const passwordPlaceholder = isGuest ? '游客密码明文展示，可直接修改' : '不修改请留空';

  const modal = document.createElement('div');
  modal.className = 'auth-modal';
  modal.innerHTML = `
    <div class="auth-modal-content">
      <button class="auth-modal-close">×</button>
      <h2 class="auth-modal-title">用户信息</h2>
      
      <div class="profile-avatar-section">
        <div class="profile-avatar-preview" style="background-image: url('${user.avatar}')"></div>
        <button id="refresh-avatar-btn" class="profile-refresh-btn">🔄 随机更换头像</button>
      </div>
      
      <div class="profile-field disabled">
        <label>用户名</label>
        <input type="text" class="auth-form-input" value="${user.username}" disabled />
      </div>
      
      <div class="profile-field">
        <label>昵称</label>
        <input type="text" id="edit-nickname" class="auth-form-input" value="${user.nickname}" maxlength="100" />
      </div>
      
      <div class="profile-field password-field">
        <label>密码（6~20 位）</label>
        <input type="${passwordType}" id="edit-password" class="auth-form-input" value="${passwordValue}" placeholder="${passwordPlaceholder}" minlength="6" maxlength="20" />
      </div>
      
      <div class="profile-modal-actions">
        <button id="save-profile-btn" class="auth-submit-btn">保存</button>
        <button id="logout-btn" class="auth-submit-btn" style="background:#ff4d4f;">退出登录</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('.auth-modal-close');
  const refreshBtn = modal.querySelector('#refresh-avatar-btn');
  const saveBtn = modal.querySelector('#save-profile-btn');
  const logoutBtn = modal.querySelector('#logout-btn');
  const nicknameInput = modal.querySelector('#edit-nickname');
  const passwordInput = modal.querySelector('#edit-password');

  function closeModal() {
    modal.remove();
  }

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // 刷新头像
  refreshBtn.addEventListener('click', async () => {
    const originalText = refreshBtn.textContent;
    refreshBtn.textContent = '换脸中...';
    refreshBtn.disabled = true;

    try {
      const result = await authService.refreshAvatar();
      if (result.code === 200) {
        const newAvatar = result.data.avatar;
        const preview = modal.querySelector('.profile-avatar-preview');
        preview.style.backgroundImage = `url('${newAvatar}')`;
        
        // 更新本地存储
        const updatedUser = { ...user, avatar: newAvatar };
        localStorage.setItem(authService.userKey, JSON.stringify(updatedUser));
        if (onProfileUpdate) onProfileUpdate(updatedUser);
      } else {
        showToast(friendlyErrorMsg(result, '头像刷新失败'));
      }
    } catch (err) {
      showToast('头像刷新失败：' + err.message);
    } finally {
      refreshBtn.textContent = originalText;
      refreshBtn.disabled = false;
    }
  });

  // 保存资料
  saveBtn.addEventListener('click', async () => {
    const nickname = nicknameInput.value.trim();
    const newPassword = passwordInput.value.trim();

    if (!nickname) {
      showToast('昵称不能为空');
      return;
    }

    const btn = saveBtn;
    btn.disabled = true;
    btn.textContent = '保存中...';

    try {
      const result = await authService.updateProfile(nickname, newPassword || undefined);
      if (result.code === 200) {
        // 重新获取用户信息
        const userInfo = await authService.getCurrentUserInfo();
        if (userInfo.code === 200) {
          authService.saveAuth(userInfo.data, authService.getToken());
          closeModal();
          if (onProfileUpdate) onProfileUpdate(userInfo.data);
        }
      } else {
        showToast(friendlyErrorMsg(result, '保存失败'));
      }
    } catch (err) {
      showToast('保存失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '保存';
    }
  });

  // 退出登录
  logoutBtn.addEventListener('click', () => {
    closeModal();
    showConfirmModal('确定要退出登录吗？', async () => {
      await authService.logout();
      if (onLogout) onLogout();
    });
  });
}

export function setProfileUpdateCallback(callback) {
  onProfileUpdate = callback;
}

export function setLogoutCallback(callback) {
  onLogout = callback;
}
