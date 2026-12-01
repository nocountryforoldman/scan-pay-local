// 公共工具函数

/**
 * 从表单收集数据（包括 checkbox）
 */
export function getFormData(form) {
  const data = {};
  new FormData(form).forEach((v, k) => {
    if (v !== '') data[k] = v;
  });
  form.querySelectorAll('input[type="checkbox"]').forEach(el => {
    data[el.name] = el.checked;
  });
  return data;
}

/**
 * 防抖
 */
export function debounce(fn, delay = 50) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * 格式化时间（HH:MM 或 H:MM AM/PM）
 */
export function formatTime(date, is24h = true) {
  const h = date.getHours();
  const m = date.getMinutes().toString().padStart(2, '0');
  if (is24h) return `${h.toString().padStart(2, '0')}:${m}`;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${period}`;
}

/**
 * 格式化日期时间（YYYY-MM-DD HH:MM）
 */
export function formatDateTime(dt) {
  const d = dt instanceof Date ? dt : new Date(dt);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const M = (d.getMonth() + 1).toString().padStart(2, '0');
  const D = d.getDate().toString().padStart(2, '0');
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${y}-${M}-${D} ${h}:${m}`;
}

/**
 * 转账状态映射
 */
export const TRANSFER_STATUS = {
  pending:  { text: '待确认收款', class: 'pending' },
  success:  { text: '已存入零钱', class: 'success' },
  refunded: { text: '已退还',     class: 'refunded' },
  expired:  { text: '已过期',     class: 'refunded' }
};

/**
 * 动态加载 html-to-image
 */
let htmlToImagePromise;
export function loadHtmlToImage() {
  if (!htmlToImagePromise) {
    htmlToImagePromise = import(
      '../../vendor/html-to-image.esm.js'
    );
  }
  return htmlToImagePromise;
}

/**
 * 信号格数 → 阶梯高度数组
 */
export function signalBars(level) {
  // level: '1格' | '2格' | '满格' | '无'
  const map = { '1格': 1, '2格': 2, '满格': 3 };
  const active = map[level] || 0;
  return [1, 2, 3].map(i => i <= active);
}

/**
 * WiFi 信号图标（按等级显示弧线）
 */
export function wifiLevel(level) {
  const map = { '1格': 1, '2格': 2, '满格': 3 };
  return map[level] || 0;
}
