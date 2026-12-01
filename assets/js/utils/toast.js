/**
 * 全局 Toast 提示工具
 * 复用 common.css 中 .login-required-toast / .success-toast 样式，统一替代原生 alert 弹窗。
 */

// 普通提示 toast（默认 1.8 秒后自动消失）
export function showToast(msg, duration = 1800) {
  const toast = document.createElement('div');
  toast.className = 'login-required-toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

// 成功提示 toast
export function showSuccessToast(msg, duration = 1800) {
  const toast = document.createElement('div');
  toast.className = 'success-toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}
