const GAS_URL_STORAGE_KEY = 'on_luyen_toan_thcs_gas_url';

// Thầy có thể dán trực tiếp link Web App Google Apps Script vào biến DEFAULT_GAS_URL bên dưới
// hoặc nhập ngay trong nút "Cấu hình API" trên thanh tiêu đề của trang web.
export const DEFAULT_GAS_URL = import.meta.env.VITE_GAS_WEB_APP_URL || '';

export function getGasUrl() {
  try {
    const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // ignore storage error
  }
  return DEFAULT_GAS_URL;
}

export function setGasUrl(url) {
  try {
    localStorage.setItem(GAS_URL_STORAGE_KEY, (url || '').trim());
  } catch {
    // ignore storage error
  }
}

export async function callGasApi(action, payload = {}) {
  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { ok: false, offline: true, message: 'Chưa cấu hình URL Google Apps Script.' };
  }

  const res = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({ action, ...payload })
  });

  if (!res.ok) {
    throw new Error(`Lỗi kết nối máy chủ (${res.status})`);
  }

  return await res.json();
}
