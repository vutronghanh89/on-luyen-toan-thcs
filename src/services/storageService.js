import { INITIAL_DATA } from "../data/initialData";

const STORAGE_KEY = "THCS_CHAN_HUNG_EXAM_APP_V2";

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DATA));
      return INITIAL_DATA;
    }
    const parsed = JSON.parse(raw);
    return {
      settings: { ...INITIAL_DATA.settings, ...(parsed.settings || {}) },
      users: parsed.users || INITIAL_DATA.users,
      exams: parsed.exams || INITIAL_DATA.exams,
      lessons: parsed.lessons || INITIAL_DATA.lessons,
      topics: parsed.topics || INITIAL_DATA.topics,
      results: parsed.results || INITIAL_DATA.results
    };
  } catch (e) {
    return INITIAL_DATA;
  }
}

export function saveAppState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Lỗi lưu LocalStorage:", e);
  }
}

export function resetAppState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DATA));
  return INITIAL_DATA;
}

// Đồng bộ dữ liệu lên Google Sheets qua Google Apps Script Web App (nếu GV cấu hình URL)
export async function syncWithGoogleSheets(gasUrl, action, payload) {
  if (!gasUrl || !gasUrl.trim()) return null;
  try {
    const res = await fetch(gasUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, payload })
    });
    return await res.json();
  } catch (e) {
    console.warn("Đồng bộ Google Sheets tạm thời gián đoạn:", e);
    return null;
  }
}
