import { authService } from '../services/auth.js';
import { showAuthModal } from '../components/auth.js?v=3';

/**
 * 显示未登录提示
 */
export function showLoginRequiredToast() {
  const toast = document.createElement('div');
  toast.className = 'login-required-toast';
  toast.textContent = '请先登录后再操作';
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3000);
}

/**
 * 同步顶部导航头像为登录用户头像
 */
function syncHeaderAvatar(user) {
  const avatarEl = document.getElementById('user-avatar');
  if (avatarEl && user && user.avatar) avatarEl.src = user.avatar;
}

/**
 * 检查登录状态，如未登录则弹出登录窗口
 * @returns {boolean} 是否已登录
 */
export function checkLoginForGenerate() {
  // 本地版：无需登录
  return true;
}
