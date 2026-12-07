import { INITIAL_DATA } from "../data/initialData";
import { fileToBase64 } from "./geminiService";

const STORAGE_KEY = "THCS_CHAN_HUNG_EXAM_APP_V3";

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DATA));
      return INITIAL_DATA;
    }
    const parsed = JSON.parse(raw);
    const pSet = parsed.settings || {};
    return {
      settings: {
        ...INITIAL_DATA.settings,
        ...pSet,
        gasApiUrl: pSet.gasApiUrl || INITIAL_DATA.settings.gasApiUrl,
        geminiApiKey: pSet.geminiApiKey || INITIAL_DATA.settings.geminiApiKey,
        driveRootFolderId: pSet.driveRootFolderId || INITIAL_DATA.settings.driveRootFolderId
      },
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

// Đồng bộ trạng thái với Google Sheets qua Google Apps Script Web App
// Dùng GET có tham số chống cache cho GET_STATE để điện thoại luôn tải được ngay lập tức
export async function syncWithGoogleSheets(gasUrl, action, payload = null) {
  if (!gasUrl || !gasUrl.trim()) return null;
  const cleanUrl = gasUrl.trim();
  try {
    if (action === "GET_STATE") {
      const sep = cleanUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${cleanUrl}${sep}action=GET_STATE&t=${Date.now()}`, {
        method: "GET",
        cache: "no-store"
      });
      return await res.json();
    }
    const res = await fetch(cleanUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, payload })
    });
    return await res.json();
  } catch (e) {
    console.warn("Đồng bộ Google Sheets:", e);
    return null;
  }
}

// Tải file Đề & file Đáp án từ Web lên Google Drive thông qua Google Apps Script API
// Tự động tạo thư mục con, cấp quyền xem công khai cho HS và ghi link + đáp án vào Google Sheet
export async function uploadExamFilesToGoogleDrive(gasUrl, examMeta, fileDeObj, fileDapAnObj) {
  if (!gasUrl || !gasUrl.trim()) {
    throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
  }

  let fileDePayload = null;
  if (fileDeObj) {
    fileDePayload = {
      name: fileDeObj.name,
      mimeType: fileDeObj.type || "application/pdf",
      base64: await fileToBase64(fileDeObj)
    };
  }

  let fileDapAnPayload = null;
  if (fileDapAnObj) {
    fileDapAnPayload = {
      name: fileDapAnObj.name,
      mimeType: fileDapAnObj.type || "application/pdf",
      base64: await fileToBase64(fileDapAnObj)
    };
  }

  const res = await fetch(gasUrl.trim(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "UPLOAD_EXAM_TO_DRIVE_AND_SHEET",
      payload: {
        ...examMeta,
        fileDe: fileDePayload,
        fileDapAn: fileDapAnPayload
      }
    })
  });

  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error || data.message || "Lỗi tải file lên Google Drive!");
  }
  return data;
}

// Cập nhật thông tin đề thi (tên đề, video, mốc thời gian) và tải lại file Đề / Đáp án nếu giáo viên chọn file mới
export async function updateExamFilesInGoogleDrive(gasUrl, examMeta, fileDeObj, fileDapAnObj) {
  if (!gasUrl || !gasUrl.trim()) {
    throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
  }

  let fileDePayload = null;
  if (fileDeObj) {
    fileDePayload = {
      name: fileDeObj.name,
      mimeType: fileDeObj.type || "application/pdf",
      base64: await fileToBase64(fileDeObj)
    };
  }

  let fileDapAnPayload = null;
  if (fileDapAnObj) {
    fileDapAnPayload = {
      name: fileDapAnObj.name,
      mimeType: fileDapAnObj.type || "application/pdf",
      base64: await fileToBase64(fileDapAnObj)
    };
  }

  const res = await fetch(gasUrl.trim(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "UPDATE_EXAM_IN_DRIVE_AND_SHEET",
      payload: {
        ...examMeta,
        fileDe: fileDePayload,
        fileDapAn: fileDapAnPayload
      }
    })
  });

  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error || data.message || "Lỗi cập nhật đề thi trên Google Drive & Sheets!");
  }
  return data;
}
