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

async function postJsonToGasWithTimeout(gasUrl, bodyObj, timeoutMs = 55000, keepalive = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(gasUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(bodyObj),
      keepalive: Boolean(keepalive),
      signal: controller.signal
    });
    const rawText = await res.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (parseErr) {
      if (rawText.includes("DriveApp") || rawText.includes("Authorization") || rawText.includes("accounts.google.com")) {
        throw new Error("Apps Script chưa được cấp quyền DriveApp hoặc chưa triển khai bản mới!");
      }
      throw new Error("Phản hồi từ Google Apps Script không hợp lệ. Vui lòng kiểm tra lại URL triển khai!");
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Kết nối tới Google Drive / Sheets quá thời gian chờ (55 giây). Vui lòng thử lại!");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Đồng bộ trạng thái với Google Sheets qua Google Apps Script Web App
export async function syncWithGoogleSheets(gasUrl, action, payload = null, timeoutMs = 6000, options = {}) {
  if (!gasUrl || !gasUrl.trim()) return null;
  const cleanUrl = gasUrl.trim();
  try {
    if (action === "GET_STATE") {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const sep = cleanUrl.includes("?") ? "&" : "?";
        const res = await fetch(`${cleanUrl}${sep}action=GET_STATE&t=${Date.now()}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal
        });
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    }
    return await postJsonToGasWithTimeout(cleanUrl, { action, payload }, 45000, Boolean(options?.keepalive));
  } catch (e) {
    console.warn("Đồng bộ Google Sheets:", e);
    return null;
  }
}

// Tải file Đề & file Đáp án từ Web lên Google Drive thông qua Google Apps Script API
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

  const data = await postJsonToGasWithTimeout(
    gasUrl,
    {
      action: "UPLOAD_EXAM_TO_DRIVE_AND_SHEET",
      payload: {
        ...examMeta,
        fileDe: fileDePayload,
        fileDapAn: fileDapAnPayload
      }
    },
    60000
  );

  if (!data || !data.success) {
    throw new Error(data?.error || data?.message || "Lỗi tải file lên Google Drive!");
  }
  return data;
}

// Cập nhật đề thi: Ghi đè trường thay đổi (xóa file gốc trên Drive thay bằng file mới), giữ nguyên trường để trống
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

  const data = await postJsonToGasWithTimeout(
    gasUrl,
    {
      action: "UPDATE_EXAM_IN_DRIVE_AND_SHEET",
      payload: {
        ...examMeta,
        fileDe: fileDePayload,
        fileDapAn: fileDapAnPayload
      }
    },
    60000
  );

  if (!data || !data.success) {
    throw new Error(data?.error || data?.message || "Lỗi cập nhật đề thi trên Google Drive & Sheets!");
  }
  return data;
}

// Tải tài liệu Chuyên đề (.PDF / .DOCX) lên Google Drive & ghi vào tab ChuyenDe trên Google Sheet
export async function uploadTopicFileToGoogleDrive(gasUrl, topicMeta, fileTaiLieuObj) {
  if (!gasUrl || !gasUrl.trim()) {
    throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
  }

  let filePayload = null;
  if (fileTaiLieuObj) {
    filePayload = {
      name: fileTaiLieuObj.name,
      mimeType: fileTaiLieuObj.type || "application/pdf",
      base64: await fileToBase64(fileTaiLieuObj)
    };
  }

  const data = await postJsonToGasWithTimeout(
    gasUrl,
    {
      action: "UPLOAD_TOPIC_TO_DRIVE_AND_SHEET",
      payload: {
        ...topicMeta,
        fileTaiLieu: filePayload
      }
    },
    60000
  );

  if (!data || !data.success) {
    throw new Error(data?.error || data?.message || "Lỗi tải tài liệu chuyên đề lên Google Drive!");
  }
  return data;
}

// Cập nhật Chuyên đề: Ghi đè thông tin & thay thế file tài liệu cũ trên Drive (đưa file cũ vào Thùng rác)
export async function updateTopicInGoogleDrive(gasUrl, topicMeta, fileTaiLieuObj) {
  if (!gasUrl || !gasUrl.trim()) {
    throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
  }

  let filePayload = null;
  if (fileTaiLieuObj) {
    filePayload = {
      name: fileTaiLieuObj.name,
      mimeType: fileTaiLieuObj.type || "application/pdf",
      base64: await fileToBase64(fileTaiLieuObj)
    };
  }

  const data = await postJsonToGasWithTimeout(
    gasUrl,
    {
      action: "UPDATE_TOPIC_IN_DRIVE_AND_SHEET",
      payload: {
        ...topicMeta,
        fileTaiLieu: filePayload
      }
    },
    60000
  );

  if (!data || !data.success) {
    throw new Error(data?.error || data?.message || "Lỗi cập nhật chuyên đề trên Google Drive & Sheets!");
  }
  return data;
}

// Xóa Chuyên đề khỏi tab ChuyenDe & đưa thư mục/file tài liệu vào Thùng rác Drive
export async function deleteTopicFromGoogleDrive(gasUrl, topicMeta) {
  if (!gasUrl || !gasUrl.trim()) return null;
  try {
    return await postJsonToGasWithTimeout(
      gasUrl,
      {
        action: "DELETE_TOPIC_FROM_DRIVE_AND_SHEET",
        payload: topicMeta
      },
      30000
    );
  } catch (e) {
    console.warn("Xóa chuyên đề trên Drive/Sheet:", e);
    return null;
  }
}
