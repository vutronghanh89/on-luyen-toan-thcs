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
        gasApiUrl: (pSet.gasApiUrl && pSet.gasApiUrl.indexOf("AKfycbwbV3B3wwsPI7ifBWVcN5aQX2qM4W4TdqLBWssOWV-cghvaTY3tU273RUw4_nGR_CPx") === -1)
          ? pSet.gasApiUrl
          : INITIAL_DATA.settings.gasApiUrl,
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
      throw new Error(`Kết nối tới Google Drive / Sheets quá thời gian chờ (${Math.round(timeoutMs / 1000)} giây). Vui lòng thử lại hoặc kiểm tra dung lượng tệp!`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Đồng bộ trạng thái với Google Sheets qua Google Apps Script Web App
export async function syncWithGoogleSheets(gasUrl, action = "GET_STATE", payload = null, timeoutMs = 15000, keepalive = false) {
  if (!gasUrl || !gasUrl.trim()) return null;
  try {
    return await postJsonToGasWithTimeout(
      gasUrl,
      { action, payload },
      timeoutMs,
      keepalive
    );
  } catch (error) {
    console.warn("Lỗi đồng bộ Google Sheets:", error);
    return null;
  }
}

const MAX_GAS_UPLOAD_BYTES = 18 * 1024 * 1024; // ~18MB (giới hạn an toàn trước khi mã hóa Base64 gửi qua Apps Script)

async function buildFilePayload(fileObj, label) {
  if (!fileObj) return null;
  if (fileObj.size > MAX_GAS_UPLOAD_BYTES) {
    const sizeMb = (fileObj.size / (1024 * 1024)).toFixed(1);
    throw new Error(`${label} "${fileObj.name}" có dung lượng ${sizeMb} MB (vượt giới hạn 18 MB của Google Apps Script). Vui lòng nén nhẹ tệp PDF hoặc dán link Google Drive trực tiếp!`);
  }
  return {
    name: fileObj.name,
    mimeType: fileObj.type || "application/pdf",
    base64: await fileToBase64(fileObj)
  };
}

// Tải file Đề & file Đáp án từ Web lên Google Drive thông qua Google Apps Script API
// Tách gửi tuần tự từng tệp khi có cả file Đề và file Đáp án để tránh quá tải/timeout 30s trên Google Apps Script
export async function uploadExamFilesToGoogleDrive(gasUrl, examMeta, fileDeObj, fileDapAnObj) {
  if (!gasUrl || !gasUrl.trim()) {
    throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
  }

  const fileDePayload = await buildFilePayload(fileDeObj, "Tệp Đề thi");
  const fileDapAnPayload = await buildFilePayload(fileDapAnObj, "Tệp Đáp án");

  const data = await postJsonToGasWithTimeout(
    gasUrl,
    {
      action: "UPLOAD_EXAM_TO_DRIVE_AND_SHEET",
      payload: {
        ...examMeta,
        fileDe: fileDePayload,
        fileDapAn: fileDePayload ? null : fileDapAnPayload
      }
    },
    120000
  );

  if (!data || !data.success) {
    throw new Error(data?.error || data?.message || "Lỗi tải file lên Google Drive!");
  }

  if (fileDePayload && fileDapAnPayload) {
    const step2 = await postJsonToGasWithTimeout(
      gasUrl,
      {
        action: "UPDATE_EXAM_IN_DRIVE_AND_SHEET",
        payload: {
          maDe: data.maDe || examMeta.maDe,
          tenDe: examMeta.tenDe,
          chuyenDe: examMeta.chuyenDe,
          thoiGian: examMeta.thoiGian,
          driveRootFolderId: examMeta.driveRootFolderId,
          driveFolderUrl: data.folderUrl || "",
          oldPdfDeDriveId: data.pdfDePreviewUrl || "",
          oldPdfDapAnDriveId: "",
          pdfDeDriveId: data.pdfDePreviewUrl || "",
          pdfDapAnDriveId: "",
          fileDe: null,
          fileDapAn: fileDapAnPayload,
          questions: []
        }
      },
      120000
    );

    if (!step2 || !step2.success) {
      throw new Error(step2?.error || step2?.message || "Đã lưu tệp Đề thi nhưng lỗi khi tải tệp Đáp án lên Drive!");
    }

    return {
      ...data,
      pdfDapAnPreviewUrl: step2.pdfDapAnPreviewUrl || data.pdfDapAnPreviewUrl,
      folderUrl: step2.folderUrl || data.folderUrl
    };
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
    120000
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
    120000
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
    120000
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

// Xóa Đề thi khỏi DanhSachDe, DapAnChuan & đưa thư mục/file trên Drive vào Thùng rác
export async function deleteExamFromGoogleDrive(gasUrl, examMeta) {
  if (!gasUrl || !gasUrl.trim()) return null;
  try {
    return await postJsonToGasWithTimeout(
      gasUrl,
      {
        action: "DELETE_EXAM_FROM_DRIVE_AND_SHEET",
        payload: examMeta
      },
      30000
    );
  } catch (e) {
    console.warn("Xóa đề thi trên Drive/Sheet:", e);
    return null;
  }
}
