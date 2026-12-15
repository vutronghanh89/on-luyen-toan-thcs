// =========================================================================
// FILE: backend_google_sheets/Code.gs
// CHỨC NĂNG: Cầu nối API Google Drive + Google Sheets cho Web App trên GitHub
// 1. Nhận file Đề & file Đáp án từ Web -> Tạo thư mục trên Google Drive ->
//    Lưu file (tự chuyển DOCX sang PDF nếu cần) -> Cấp quyền xem công khai ->
//    Tự động lưu link Drive + Đáp án chuẩn + Mốc thời gian vào Google Sheet.
// 2. Cập nhật đề thi: Ghi đè trường thay đổi, XÓA file gốc cũ trên Drive thay
//    bằng file mới, giữ nguyên các trường để trống.
// =========================================================================

const ROOT_DRIVE_FOLDER_ID = "1iWDXkW5Aynii_n0o2gKdnyGj4K5lUa6T";

function extractDriveFileIdFromUrl(url) {
  if (!url) return "";
  const s = String(url).trim();
  const m = s.match(/\/d\/([a-zA-Z0-9_-]{15,})/) || s.match(/id=([a-zA-Z0-9_-]{15,})/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  return "";
}

function trashDriveFileByIdSafe(fileId, trashLog) {
  if (!fileId) return false;
  try {
    const f = DriveApp.getFileById(fileId);
    if (!f.isTrashed()) {
      f.setTrashed(true);
      if (trashLog) trashLog.count = (trashLog.count || 0) + 1;
      return true;
    }
  } catch (e) {
    Logger.log("Không thể đưa file cũ vào thùng rác ID=" + fileId + ": " + e.message);
    if (trashLog && trashLog.errors) trashLog.errors.push(e.message);
  }
  return false;
}

function findExamFolderByCode(rootFolder, folderUrl, maDe) {
  const folderIdMatch = String(folderUrl || "").match(/[-\w]{25,}/);
  if (folderIdMatch) {
    try {
      const f = DriveApp.getFolderById(folderIdMatch[0]);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }
  if (maDe) {
    const prefix = maDe + " - ";
    const folders = rootFolder.getFolders();
    while (folders.hasNext()) {
      const sub = folders.next();
      if (sub.getName().indexOf(prefix) === 0 && !sub.isTrashed()) {
        return sub;
      }
    }
  }
  return null;
}

function syncUsersSheetFromArray(ss, users, results) {
  if (!Array.isArray(users)) return;
  const headers = [
    "ID", "Username", "Password", "HoTen", "VaiTro",
    "Lop", "Truong", "SDT", "Email", "TrangThai",
    "NgayTao", "LanDangNhapCuoi", "SoDeDaThi",
    "ThoiGianHoatDongPhut", "SoLanDangNhap", "DiemCaoNhat"
  ];
  const sheet = ensureSheetWithHeaders(ss, "TaiKhoanHocSinh", headers);
  const maxRows = Math.max(sheet.getLastRow(), 2);
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  if (users.length === 0) return;

  const safeResults = Array.isArray(results) ? results : [];
  const rows = users.map(function(u) {
    const uResults = safeResults.filter(function(r) {
      return r.studentId === u.id || (r.studentName && u.fullName && String(r.studentName).trim().toLowerCase() === String(u.fullName).trim().toLowerCase());
    });
    let bestScore = "";
    if (uResults.length > 0) {
      let maxS = -1;
      uResults.forEach(function(r) {
        const sc = Number(r.totalScore) || 0;
        if (sc > maxS) maxS = sc;
      });
      if (maxS >= 0) bestScore = maxS;
    }
    const examsDone = Math.max(uResults.length, Number(u.examsCompleted) || 0);

    return [
      u.id || ("STU_" + new Date().getTime()),
      u.username || "",
      String(u.password || "123456"),
      u.fullName || "",
      u.role || "STUDENT",
      u.studentClass || "",
      u.school || "THCS Chấn Hưng",
      String(u.phone || ""),
      u.email || "",
      u.status || "Hoạt động",
      u.createdAt || "",
      u.lastLoginAt || "",
      examsDone,
      Number(u.totalTimeMinutes) || 0,
      Number(u.loginCount) || 0,
      bestScore
    ];
  });

  const dataRange = sheet.getRange(2, 1, rows.length, headers.length);
  sheet.getRange(2, 3, rows.length, 1).setNumberFormat("@");
  sheet.getRange(2, 8, rows.length, 1).setNumberFormat("@");
  dataRange.setValues(rows);
}

const KET_QUA_HEADERS = [
  "MaKetQua", "HoTenHocSinh", "Lop", "MaDe", "TenDe",
  "DiemPhanI", "DiemPhanII", "DiemPhanIII", "TongDiem",
  "SoCauDung", "TongSoCau", "ThoiGianLamPhut", "ThoiDiemNop",
  "MaHocSinh", "NhanXetAI", "ChiTietCauHoi"
];

function serializeResultRow(r) {
  const totalQ = Number(r.totalQuestions) || ((Number(r.correctCount) || 0) + (Number(r.wrongCount) || 0));
  let detailsJson = "";
  if (Array.isArray(r.questionDetails) && r.questionDetails.length > 0) {
    try {
      const compact = r.questionDetails.map(function(q) {
        return {
          id: q.id,
          part: q.part,
          num: q.num,
          topic: q.topic || "",
          answer: q.answer,
          timestampSec: Number(q.timestampSec) || 0,
          userAnswer: q.userAnswer !== undefined ? q.userAnswer : null,
          subRightCount: q.subRightCount !== undefined ? q.subRightCount : null,
          isCorrect: Boolean(q.isCorrect),
          earned: Number(q.earned) || 0
        };
      });
      detailsJson = JSON.stringify(compact);
    } catch (e) {
      detailsJson = "";
    }
  }
  return [
    r.id || ("KQ_" + new Date().getTime()),
    r.studentName || "",
    r.studentClass || "",
    r.maDe || "",
    r.tenDe || "",
    Number(r.scoreP1) || 0,
    Number(r.scoreP2) || 0,
    Number(r.scoreP3) || 0,
    Number(r.totalScore) || 0,
    Number(r.correctCount) || 0,
    totalQ,
    Number(r.durationMinutes) || 0,
    r.submittedAt || "",
    r.studentId || "",
    r.aiFeedback || "",
    detailsJson
  ];
}

function appendResultToSheet(ss, r) {
  if (!r) return;
  const sheet = ensureSheetWithHeaders(ss, "KetQuaThi", KET_QUA_HEADERS);
  sheet.appendRow(serializeResultRow(r));
}

function syncResultsSheetFromArray(ss, results) {
  if (!Array.isArray(results)) return;
  const sheet = ensureSheetWithHeaders(ss, "KetQuaThi", KET_QUA_HEADERS);
  const maxRows = Math.max(sheet.getLastRow(), 2);
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, KET_QUA_HEADERS.length).clearContent();
  }
  if (results.length === 0) return;

  const rows = results.map(serializeResultRow);
  sheet.getRange(2, 1, rows.length, KET_QUA_HEADERS.length).setValues(rows);
}

function parseSheetNum(val) {
  if (typeof val === "number") return val;
  const s = String(val || "").trim().replace(",", ".");
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

function readResultsFromSheet(ss, users) {
  const sheet = ss.getSheetByName("KetQuaThi");
  if (!sheet || sheet.getLastRow() < 2) return [];
  const numCols = Math.min(16, Math.max(13, sheet.getLastColumn()));
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getDisplayValues();
  const nameToId = {};
  (users || []).forEach(function(u) {
    if (u.fullName && u.id) {
      nameToId[String(u.fullName).trim().toLowerCase()] = u.id;
    }
  });

  const parsed = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const id = String(r[0] || "").trim();
    const studentName = String(r[1] || "").trim();
    const maDe = String(r[3] || "").trim();
    if (!id && !maDe) continue;

    const correctCount = parseSheetNum(r[9]);
    const totalQuestions = parseSheetNum(r[10]);
    const studentId = (numCols >= 14 ? String(r[13] || "").trim() : "") || nameToId[studentName.toLowerCase()] || "";
    const aiFeedback = numCols >= 15 ? String(r[14] || "") : "";
    let questionDetails = [];
    if (numCols >= 16 && r[15]) {
      try {
        const qd = JSON.parse(String(r[15]));
        if (Array.isArray(qd)) questionDetails = qd;
      } catch (e) {}
    }

    parsed.push({
      id: id || ("KQ_ROW_" + (i + 2)),
      studentId: studentId,
      studentName: studentName,
      studentClass: String(r[2] || "").trim(),
      maDe: maDe,
      tenDe: String(r[4] || "").trim(),
      scoreP1: parseSheetNum(r[5]),
      scoreP2: parseSheetNum(r[6]),
      scoreP3: parseSheetNum(r[7]),
      totalScore: parseSheetNum(r[8]),
      correctCount: correctCount,
      wrongCount: Math.max(0, totalQuestions - correctCount),
      totalQuestions: totalQuestions,
      durationMinutes: parseSheetNum(r[11]),
      submittedAt: String(r[12] || "").trim(),
      aiFeedback: aiFeedback,
      questionDetails: questionDetails
    });
  }
  return parsed.reverse();
}

function updateUserActivityInSheet(ss, userObj) {
  if (!userObj) return;
  const sheet = ss.getSheetByName("TaiKhoanHocSinh");
  if (!sheet || sheet.getLastRow() < 2) return;
  const lastRow = sheet.getLastRow();
  const idsAndUsernames = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
  const targetId = String(userObj.id || "").trim();
  const targetUname = String(userObj.username || "").trim().toLowerCase();

  let foundRow = -1;
  for (let i = 0; i < idsAndUsernames.length; i++) {
    const rowId = String(idsAndUsernames[i][0] || "").trim();
    const rowUname = String(idsAndUsernames[i][1] || "").trim().toLowerCase();
    if ((targetId && rowId === targetId) || (targetUname && rowUname === targetUname)) {
      foundRow = i + 2;
      break;
    }
  }
  if (foundRow < 0) return;

  if (userObj.lastLoginAt) {
    sheet.getRange(foundRow, 12).setValue(userObj.lastLoginAt);
  }
  if (userObj.examsCompleted !== undefined) {
    const curExams = Number(sheet.getRange(foundRow, 13).getValue()) || 0;
    sheet.getRange(foundRow, 13).setValue(Math.max(curExams, Number(userObj.examsCompleted) || 0));
  }
  if (userObj.totalTimeMinutes !== undefined) {
    const curTime = Number(sheet.getRange(foundRow, 14).getValue()) || 0;
    sheet.getRange(foundRow, 14).setValue(Math.max(curTime, Number(userObj.totalTimeMinutes) || 0));
  }
  if (userObj.loginCount !== undefined) {
    const curLogins = Number(sheet.getRange(foundRow, 15).getValue()) || 0;
    sheet.getRange(foundRow, 15).setValue(Math.max(curLogins, Number(userObj.loginCount) || 0));
  }
  if (userObj.latestScore !== undefined && userObj.latestScore !== null && userObj.latestScore !== "") {
    const curBest = Number(sheet.getRange(foundRow, 16).getValue());
    const newScore = Number(userObj.latestScore) || 0;
    if (isNaN(curBest) || newScore > curBest) {
      sheet.getRange(foundRow, 16).setValue(newScore);
    }
  }
}

function readSettingsFromSheet(ss) {
  const defaults = {
    appTitle: "Ôn luyện vào 10 Toán 9 & KHTN",
    schoolName: "Trường THCS Chấn Hưng",
    geminiApiKey: "",
    gasApiUrl: "",
    driveRootFolderId: ROOT_DRIVE_FOLDER_ID
  };
  const sheet = ss.getSheetByName("CauHinh");
  if (!sheet || sheet.getLastRow() < 2) return defaults;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues();
  rows.forEach(function(r) {
    const k = String(r[0] || "").trim();
    const v = String(r[1] || "").trim();
    if (k && v && k !== "geminiApiKey") {
      defaults[k] = v;
    }
  });
  return defaults;
}

function syncSettingsToSheet(ss, settings) {
  if (!settings || typeof settings !== "object") return;
  const sheet = ensureSheetWithHeaders(ss, "CauHinh", ["Key", "Value"]);
  const maxRows = Math.max(sheet.getLastRow(), 2);
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, 2).clearContent();
  }
  const pairs = [
    ["appTitle", settings.appTitle || "Ôn luyện vào 10 Toán 9 & KHTN"],
    ["schoolName", settings.schoolName || "Trường THCS Chấn Hưng"],
    ["driveRootFolderId", settings.driveRootFolderId || ROOT_DRIVE_FOLDER_ID]
  ];
  sheet.getRange(2, 1, pairs.length, 2).setValues(pairs);
}

function readLessonsFromSheet(ss) {
  const sheet = ss.getSheetByName("BaiHoc");
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getDisplayValues();
  const parsed = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const title = String(r[1] || "").trim();
    if (!title) continue;
    const driveLink = normalizeDrivePreviewUrlGas(String(r[3] || "").trim());
    parsed.push({
      id: String(r[0] || "").trim() || ("BH_" + (i + 1)),
      title: title,
      videoUrl: String(r[2] || "").trim(),
      driveLink: driveLink,
      hasFile: String(r[4] || "").toLowerCase() === "true" || Boolean(driveLink),
      createdAt: String(r[5] || "").trim()
    });
  }
  return parsed;
}

function syncLessonsToSheet(ss, lessons) {
  if (!Array.isArray(lessons)) return;
  const headers = ["MaBH", "TieuDe", "LinkVideo_Youtube", "LinkTaiLieu_Drive", "HasFile", "NgayTao"];
  const sheet = ensureSheetWithHeaders(ss, "BaiHoc", headers);
  const maxRows = Math.max(sheet.getLastRow(), 2);
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  if (lessons.length === 0) return;
  const rows = lessons.map(function(l, idx) {
    const driveUrl = normalizeDrivePreviewUrlGas(l.driveLink || "");
    return [
      l.id || ("BH_" + (idx + 1)),
      l.title || "",
      l.videoUrl || "",
      driveUrl,
      Boolean(l.hasFile || driveUrl) ? "TRUE" : "FALSE",
      l.createdAt || new Date().toLocaleDateString("vi-VN")
    ];
  });
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function readUsersFromSheetIfExists(ss, fallbackUsers) {
  const sheet = ss.getSheetByName("TaiKhoanHocSinh");
  if (!sheet || sheet.getLastRow() < 2) return fallbackUsers || [];
  const numCols = Math.min(16, Math.max(13, sheet.getLastColumn()));
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getDisplayValues();
  const existingMap = {};
  (fallbackUsers || []).forEach(function(u) {
    if (u.username) existingMap[String(u.username).trim().toLowerCase()] = u;
  });

  const parsedUsers = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const uname = String(r[1] || "").trim();
    if (!uname) continue;
    const prev = existingMap[uname.toLowerCase()] || {};
    const sheetMinutes = numCols >= 14 && r[13] !== "" ? Number(r[13]) : NaN;
    const sheetLogins = numCols >= 15 && r[14] !== "" ? Number(r[14]) : NaN;
    parsedUsers.push({
      id: String(r[0] || prev.id || ("STU_" + i + "_" + new Date().getTime())).trim(),
      username: uname,
      password: String(r[2] || prev.password || "123456").trim(),
      fullName: String(r[3] || prev.fullName || uname).trim(),
      role: String(r[4] || prev.role || "STUDENT").trim().toUpperCase(),
      studentClass: String(r[5] || prev.studentClass || "9A4").trim(),
      school: String(r[6] || prev.school || "THCS Chấn Hưng").trim(),
      phone: String(r[7] || prev.phone || "").trim(),
      email: String(r[8] || prev.email || "").trim(),
      status: String(r[9] || prev.status || "Hoạt động").trim(),
      createdAt: String(r[10] || prev.createdAt || "").trim(),
      lastLoginAt: String(r[11] || prev.lastLoginAt || "").trim(),
      lastActiveAt: prev.lastActiveAt || String(r[11] || "").trim(),
      totalTimeMinutes: !isNaN(sheetMinutes) ? Math.max(sheetMinutes, Number(prev.totalTimeMinutes) || 0) : (Number(prev.totalTimeMinutes) || 0),
      loginCount: !isNaN(sheetLogins) ? Math.max(sheetLogins, Number(prev.loginCount) || 0) : (Number(prev.loginCount) || 0),
      exercisesCompleted: prev.exercisesCompleted || 0,
      examsCompleted: Number(r[12]) || prev.examsCompleted || 0
    });
  }
  return parsedUsers.length > 0 ? parsedUsers : (fallbackUsers || []);
}

// Đồng bộ ngược thông tin đề & mốc thời gian từ các tab DanhSachDe / DapAnChuan nếu giáo viên sửa trực tiếp trên Sheet
function extractYouTubeIdGas(urlOrId) {
  if (!urlOrId) return "";
  const s = String(urlOrId).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|\/live\/|\/shorts\/|\/v\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : "";
}

function buildExamsFromSheets(ss, fallbackExams) {
  const safeFallback = Array.isArray(fallbackExams) ? fallbackExams : [];
  const sheetDe = ss.getSheetByName("DanhSachDe");
  const sheetDA = ss.getSheetByName("DapAnChuan");

  const fallbackMap = {};
  safeFallback.forEach(function(ex) {
    const code = String((ex && (ex.maDe || ex.MaDe)) || "").trim();
    if (code) fallbackMap[code] = ex;
  });

  const daMap = {};
  if (sheetDA && sheetDA.getLastRow() >= 2) {
    const daRows = sheetDA.getRange(2, 1, sheetDA.getLastRow() - 1, 7).getDisplayValues();
    daRows.forEach(function(r) {
      const code = String(r[0] || "").trim();
      const partNum = Number(String(r[2] || "").replace(/[^0-9]/g, "")) || 1;
      const qNum = Number(r[3]) || 0;
      if (code && qNum > 0) {
        if (!daMap[code]) daMap[code] = {};
        daMap[code][partNum + "_" + qNum] = {
          part: partNum,
          num: qNum,
          topic: String(r[4] || "").trim(),
          answerRaw: String(r[5] || "").trim(),
          timestampSec: Number(r[6]) || 0
        };
      }
    });
  }

  function buildQuestionsForExam(code, existingQuestions) {
    const qOverrides = daMap[code];
    const baseQs = Array.isArray(existingQuestions) ? existingQuestions : [];
    if (qOverrides && Object.keys(qOverrides).length > 0) {
      const existingByKey = {};
      baseQs.forEach(function(q) {
        const p = Number(String(q.part || q.Phan || "").replace(/[^0-9]/g, "")) || 1;
        const n = Number(q.num || q.CauSo) || 0;
        if (n > 0) existingByKey[p + "_" + n] = q;
      });
      const built = Object.keys(qOverrides).map(function(key) {
        const ov = qOverrides[key];
        const prevQ = existingByKey[key] || {};
        let parsedAns = ov.answerRaw;
        if (ov.part === 2) {
          if (ov.answerRaw && ov.answerRaw.indexOf("{") === 0) {
            try { parsedAns = JSON.parse(ov.answerRaw); } catch (e) {}
          } else if (prevQ.answer && typeof prevQ.answer === "object") {
            parsedAns = prevQ.answer;
          }
        }
        return {
          id: "P" + ov.part + "_C" + ov.num,
          part: ov.part,
          num: ov.num,
          topic: ov.topic || prevQ.topic || "",
          answer: parsedAns,
          timestampSec: ov.timestampSec
        };
      });
      built.sort(function(a, b) {
        if (a.part !== b.part) return a.part - b.part;
        return a.num - b.num;
      });
      return built;
    }
    return baseQs;
  }

  if (sheetDe && sheetDe.getLastRow() >= 2) {
    const lastCol = Math.max(13, sheetDe.getLastColumn());
    const rows = sheetDe.getRange(2, 1, sheetDe.getLastRow() - 1, lastCol).getDisplayValues();
    const sheetExams = [];
    rows.forEach(function(r) {
      const code = String(r[0] || "").trim();
      const title = String(r[1] || "").trim();
      if (!code && !title) return;
      const prev = fallbackMap[code] || {};
      const videoId = extractYouTubeIdGas(r[8]) || String(r[8] || "").trim() || prev.videoId || "";
      const pdfDeUrl = normalizeDrivePreviewUrlGas(String(r[5] || "").trim()) || prev.pdfDeDriveId || "";
      const pdfDapAnUrl = normalizeDrivePreviewUrlGas(String(r[6] || "").trim()) || prev.pdfDapAnDriveId || pdfDeUrl;
      const cheDoRaw = String(r[9] || "").trim().toLowerCase();
      const answerMode = cheDoRaw.indexOf("thủ") !== -1 || cheDoRaw === "manual" ? "manual" : "auto";

      sheetExams.push({
        maDe: code,
        tenDe: title || prev.tenDe || "",
        chuyenDe: String(r[2] || "").trim() || prev.chuyenDe || "Tổng hợp",
        thoiGian: Number(r[4]) || Number(prev.thoiGian) || 90,
        ngayTao: String(r[10] || "").trim() || prev.ngayTao || "",
        trangThai: String(r[11] || "").trim() || prev.trangThai || "Đã tạo xong",
        answerMode: answerMode,
        videoId: videoId,
        videoUrl: videoId ? (prev.videoUrl || "") : "",
        videoDesc: String(r[12] || "").trim() || prev.videoDesc || "",
        pdfDeDriveId: pdfDeUrl,
        pdfDapAnDriveId: pdfDapAnUrl,
        driveFolderUrl: String(r[7] || "").trim() || prev.driveFolderUrl || "",
        questions: buildQuestionsForExam(code, prev.questions)
      });
    });

    if (sheetExams.length > 0) {
      return sheetExams;
    }
  }

  return safeFallback.map(function(ex) {
    const code = String((ex && (ex.maDe || ex.MaDe)) || "").trim();
    return {
      ...ex,
      maDe: code,
      tenDe: ex.tenDe || ex.TenDe || "",
      chuyenDe: ex.chuyenDe || ex.ChuyenDe || "Tổng hợp",
      thoiGian: Number(ex.thoiGian || ex.ThoiGianLamBai) || 90,
      ngayTao: ex.ngayTao || ex.NgayTao || "",
      pdfDeDriveId: normalizeDrivePreviewUrlGas(ex.pdfDeDriveId || ex.LinkFileDe_Drive || ""),
      pdfDapAnDriveId: normalizeDrivePreviewUrlGas(ex.pdfDapAnDriveId || ex.LinkFileDapAn_Drive || ex.pdfDeDriveId || ex.LinkFileDe_Drive || ""),
      driveFolderUrl: ex.driveFolderUrl || ex.ThuMucDrive_URL || "",
      questions: buildQuestionsForExam(code, ex.questions)
    };
  });
}


// =========================================================================
// QUẢN LÝ TAB CHUYÊN ĐỀ (ChuyenDe) & TẢI TÀI LIỆU LÊN GOOGLE DRIVE
// =========================================================================
function normalizeDrivePreviewUrlGas(urlOrId) {
  if (!urlOrId) return "";
  const s = String(urlOrId).trim();
  const m = s.match(/\/d\/([a-zA-Z0-9_-]{15,})/) || s.match(/id=([a-zA-Z0-9_-]{15,})/);
  const fileId = m ? m[1] : (/^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : "");
  if (fileId) {
    return "https://drive.google.com/file/d/" + fileId + "/preview";
  }
  return s;
}

function getOrCreateTopicsParentFolder(rootFolder) {
  const folderName = "ChuyenDe - TaiLieu";
  const iter = rootFolder.getFoldersByName(folderName);
  while (iter.hasNext()) {
    const f = iter.next();
    if (!f.isTrashed()) return f;
  }
  const created = rootFolder.createFolder(folderName);
  safeSetSharingAnyoneView(created);
  return created;
}

function findTopicFolderByCode(topicsParentFolder, folderUrl, maCD) {
  const folderIdMatch = String(folderUrl || "").match(/[-\w]{25,}/);
  if (folderIdMatch) {
    try {
      const f = DriveApp.getFolderById(folderIdMatch[0]);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }
  if (maCD) {
    const prefix = maCD + " - ";
    const folders = topicsParentFolder.getFolders();
    while (folders.hasNext()) {
      const sub = folders.next();
      if (sub.getName().indexOf(prefix) === 0 && !sub.isTrashed()) {
        return sub;
      }
    }
  }
  return null;
}

function syncTopicsSheetFromArray(ss, topics) {
  if (!Array.isArray(topics)) return;
  const headers = [
    "MaCD", "TenChuyenDe", "MoTa", "LinkVideo_Youtube",
    "LinkTaiLieu_Drive", "ThuMucDrive_URL", "TenFileTaiLieu",
    "NgayTao", "TrangThai"
  ];
  const sheet = ensureSheetWithHeaders(ss, "ChuyenDe", headers);
  const maxRows = Math.max(sheet.getLastRow(), 2);
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  if (topics.length === 0) return;

  const rows = topics.map(function(t, idx) {
    const driveUrl = normalizeDrivePreviewUrlGas(t.driveLink || "");
    return [
      t.maCD || ("CD_" + (idx + 1) + "_" + new Date().getTime()),
      t.title || "",
      t.description || "",
      t.videoUrl || "",
      driveUrl,
      t.driveFolderUrl || "",
      t.fileName || "",
      t.createdAt || new Date().toLocaleDateString("vi-VN"),
      t.status || "Đang hiển thị"
    ];
  });
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function readTopicsFromSheetIfExists(ss, fallbackTopics) {
  const sheet = ss.getSheetByName("ChuyenDe");
  if (!sheet || sheet.getLastRow() < 2) return fallbackTopics || [];
  const numCols = Math.min(9, Math.max(5, sheet.getLastColumn()));
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getDisplayValues();
  const existingMap = {};
  (fallbackTopics || []).forEach(function(t) {
    if (t.maCD) existingMap[String(t.maCD).trim()] = t;
  });

  const parsedTopics = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const maCD = String(r[0] || "").trim() || ("CD_SHEET_" + (i + 1));
    const title = String(r[1] || "").trim();
    if (!title) continue;
    const prev = existingMap[maCD] || {};
    const moTa = String(r[2] || "").trim();
    const videoUrl = String(r[3] || "").trim();
    const rawDriveLink = String(r[4] || "").trim();
    const normalizedDrive = normalizeDrivePreviewUrlGas(rawDriveLink);
    const folderUrl = numCols >= 6 ? String(r[5] || "").trim() : (prev.driveFolderUrl || "");
    const fileName = numCols >= 7 ? String(r[6] || "").trim() : (prev.fileName || "");
    const createdAt = numCols >= 8 ? String(r[7] || "").trim() : (prev.createdAt || "");
    const status = numCols >= 9 ? String(r[8] || "").trim() : (prev.status || "Đang hiển thị");

    parsedTopics.push({
      maCD: maCD,
      title: title,
      description: moTa,
      videoUrl: videoUrl,
      driveLink: normalizedDrive,
      driveFolderUrl: folderUrl || prev.driveFolderUrl || "",
      fileName: fileName || prev.fileName || "",
      createdAt: createdAt || prev.createdAt || "",
      status: status || prev.status || "Đang hiển thị",
      hasFile: Boolean(normalizedDrive)
    });
  }
  return parsedTopics;
}

function readAppStateFromSheet(ss) {
  const settings = readSettingsFromSheet(ss);
  const users = readUsersFromSheetIfExists(ss, []);
  const exams = buildExamsFromSheets(ss, []);
  const topics = readTopicsFromSheetIfExists(ss, []);
  const lessons = readLessonsFromSheet(ss);
  const results = readResultsFromSheet(ss, users);

  return {
    settings: settings,
    users: users,
    exams: exams,
    lessons: lessons,
    topics: topics,
    results: results
  };
}

function writeAppStateToSheet(ss, payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.settings) {
    syncSettingsToSheet(ss, payload.settings);
  }
  if (Array.isArray(payload.users)) {
    const existingResults = readResultsFromSheet(ss, payload.users);
    syncUsersSheetFromArray(ss, payload.users, existingResults.length > 0 ? existingResults : payload.results);
  }
  if (Array.isArray(payload.lessons)) {
    syncLessonsToSheet(ss, payload.lessons);
  }
  if (Array.isArray(payload.topics)) {
    syncTopicsSheetFromArray(ss, payload.topics);
  }
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = readAppStateFromSheet(ss);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      data: data
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.message
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const action = body.action;
    const payload = body.payload || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Tạo đề mới: Tải file Đề & Đáp án lên Google Drive và lưu link + đáp án vào Google Sheet
    if (action === "UPLOAD_EXAM_TO_DRIVE_AND_SHEET") {
      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      const maDe = payload.maDe || ("DE" + new Date().getTime());
      const folderName = maDe + " - " + (payload.tenDe || "DeThi");
      const examFolder = rootFolder.createFolder(folderName);
      safeSetSharingAnyoneView(examFolder);

      let fileDeInfo = {
        fileId: extractDriveFileIdFromUrl(payload.pdfDeDriveId || ""),
        docxFileId: "",
        previewUrl: normalizeDrivePreviewUrlGas(payload.pdfDeDriveId || ""),
        viewUrl: ""
      };
      let fileDapAnInfo = {
        fileId: extractDriveFileIdFromUrl(payload.pdfDapAnDriveId || ""),
        docxFileId: "",
        previewUrl: normalizeDrivePreviewUrlGas(payload.pdfDapAnDriveId || ""),
        viewUrl: ""
      };

      try {
        if (payload.fileDe && payload.fileDe.base64) {
          fileDeInfo = saveUploadedFileAsPdfOnDrive(payload.fileDe, examFolder, "DeThi_" + maDe);
        }
      } catch (errDe) {
        try { examFolder.setTrashed(true); } catch (e) {}
        throw new Error("Lỗi lưu tệp Đề thi lên Google Drive: " + errDe.message);
      }

      try {
        if (payload.fileDapAn && payload.fileDapAn.base64) {
          fileDapAnInfo = saveUploadedFileAsPdfOnDrive(payload.fileDapAn, examFolder, "DapAn_" + maDe);
        } else if (!fileDapAnInfo.previewUrl && fileDeInfo.previewUrl) {
          fileDapAnInfo = fileDeInfo;
        }
      } catch (errDa) {
        try { examFolder.setTrashed(true); } catch (e) {}
        throw new Error("Lỗi lưu tệp Đáp án lên Google Drive: " + errDa.message);
      }

      const sheetDe = ensureSheetWithHeaders(ss, "DanhSachDe", [
        "MaDe", "TenDe", "ChuyenDe", "SoCauHoi", "ThoiGianLamBai",
        "LinkFileDe_Drive", "LinkFileDapAn_Drive", "ThuMucDrive_URL",
        "VideoID_Youtube", "CheDoDapAn", "NgayTao", "TrangThai", "MoTaMocThoiGian"
      ]);

      sheetDe.appendRow([
        maDe,
        payload.tenDe || "",
        payload.chuyenDe || "Tổng hợp",
        (payload.questions || []).length,
        payload.thoiGian || 90,
        fileDeInfo.previewUrl,
        fileDapAnInfo.previewUrl,
        examFolder.getUrl(),
        payload.videoId || "",
        payload.answerMode === "auto" ? "Tự động (Gemini AI)" : "Thủ công",
        new Date().toLocaleString("vi-VN"),
        "Đã tạo xong",
        payload.videoDesc || ""
      ]);

      const sheetDA = ensureSheetWithHeaders(ss, "DapAnChuan", [
        "MaDe", "TenDe", "Phan", "CauSo", "ChuyenDeCau", "DapAnDung", "MocThoiGianGiay"
      ]);

      const questions = payload.questions || [];
      if (questions.length > 0) {
        const rows = questions.map(function(q) {
          const ansStr = (typeof q.answer === "object") ? JSON.stringify(q.answer) : String(q.answer);
          return [
            maDe,
            payload.tenDe || "",
            "Phần " + q.part,
            q.num,
            q.topic || "",
            ansStr,
            Number(q.timestampSec) || 0
          ];
        });
        sheetDA.getRange(sheetDA.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        maDe: maDe,
        folderUrl: examFolder.getUrl(),
        pdfDeDriveId: fileDeInfo.fileId,
        pdfDePreviewUrl: fileDeInfo.previewUrl,
        pdfDapAnDriveId: fileDapAnInfo.fileId,
        pdfDapAnPreviewUrl: fileDapAnInfo.previewUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 1b. Cập nhật Đề thi:
    //     - Những ô có thay đổi/tải file mới -> ghi đè & XÓA FILE GỐC CŨ trên Drive thay bằng file mới.
    //     - Những ô để trống -> giữ nguyên giá trị & file gốc.
    if (action === "UPDATE_EXAM_IN_DRIVE_AND_SHEET") {
      const maDe = String(payload.maDe || "").trim();
      if (!maDe) throw new Error("Thiếu mã đề thi cần cập nhật!");

      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      let examFolder = findExamFolderByCode(rootFolder, payload.driveFolderUrl, maDe);
      if (!examFolder) {
        const folderName = maDe + " - " + (payload.tenDe || "DeThi");
        examFolder = rootFolder.createFolder(folderName);
        safeSetSharingAnyoneView(examFolder);
      } else if (payload.tenDe) {
        try {
          examFolder.setName(maDe + " - " + payload.tenDe);
        } catch (e) {}
      }

      const trashLog = { count: 0, errors: [] };
      const oldDeUrl = String(payload.oldPdfDeDriveId || payload.pdfDeDriveId || "");
      const oldDapAnUrl = String(payload.oldPdfDapAnDriveId || payload.pdfDapAnDriveId || "");
      const oldDeFileId = extractDriveFileIdFromUrl(oldDeUrl);
      const oldDapAnFileId = extractDriveFileIdFromUrl(oldDapAnUrl);

      let pdfDePreviewUrl = oldDeUrl;
      let pdfDapAnPreviewUrl = oldDapAnUrl;
      let keepDeIds = oldDeFileId ? [oldDeFileId] : [];
      let keepDapAnIds = oldDapAnFileId ? [oldDapAnFileId] : [];

      const hasNewDe = Boolean(payload.fileDe && payload.fileDe.base64);
      const hasNewDapAn = Boolean(payload.fileDapAn && payload.fileDapAn.base64);

      // Nếu có tải lên File Đề mới -> Lưu file mới, sau đó ĐƯA FILE ĐỀ GỐC CŨ VÀO THÙNG RÁC
      if (hasNewDe) {
        const deInfo = saveUploadedFileAsPdfOnDrive(payload.fileDe, examFolder, "DeThi_" + maDe);
        pdfDePreviewUrl = deInfo.previewUrl;
        keepDeIds = [deInfo.fileId];
        if (deInfo.docxFileId) keepDeIds.push(deInfo.docxFileId);

        if (oldDeFileId && (hasNewDapAn || oldDeFileId !== oldDapAnFileId)) {
          trashDriveFileByIdSafe(oldDeFileId, trashLog);
        }
        if (!hasNewDapAn && oldDeFileId && oldDeFileId === oldDapAnFileId) {
          keepDapAnIds = [oldDapAnFileId];
        }
      }

      // Nếu có tải lên File Đáp án mới -> Lưu file mới, sau đó ĐƯA FILE ĐÁP ÁN GỐC CŨ VÀO THÙNG RÁC
      if (hasNewDapAn) {
        const daInfo = saveUploadedFileAsPdfOnDrive(payload.fileDapAn, examFolder, "DapAn_" + maDe);
        pdfDapAnPreviewUrl = daInfo.previewUrl;
        keepDapAnIds = [daInfo.fileId];
        if (daInfo.docxFileId) keepDapAnIds.push(daInfo.docxFileId);

        if (oldDapAnFileId && keepDeIds.indexOf(oldDapAnFileId) === -1) {
          trashDriveFileByIdSafe(oldDapAnFileId, trashLog);
        }
      }

      // Dọn sạch các file cũ dư thừa trong thư mục đề thi (đưa toàn bộ file cũ không còn dùng vào Thùng rác)
      if (hasNewDe || hasNewDapAn) {
        const allAllowedIds = keepDeIds.concat(keepDapAnIds);
        if (allAllowedIds.length > 0) {
          const filesIter = examFolder.getFiles();
          while (filesIter.hasNext()) {
            const f = filesIter.next();
            const fid = f.getId();
            if (allAllowedIds.indexOf(fid) === -1 && !f.isTrashed()) {
              try {
                f.setTrashed(true);
                trashLog.count += 1;
              } catch (e) {
                trashLog.errors.push(f.getName() + ": " + e.message);
              }
            }
          }
        }
      }

      // Cập nhật dòng tương ứng trong Sheet DanhSachDe (bao gồm cột MoTaMocThoiGian)
      const sheetDe = ensureSheetWithHeaders(ss, "DanhSachDe", [
        "MaDe", "TenDe", "ChuyenDe", "SoCauHoi", "ThoiGianLamBai",
        "LinkFileDe_Drive", "LinkFileDapAn_Drive", "ThuMucDrive_URL",
        "VideoID_Youtube", "CheDoDapAn", "NgayTao", "TrangThai", "MoTaMocThoiGian"
      ]);
      const deLastRow = sheetDe.getLastRow();
      let foundRow = -1;
      if (deLastRow >= 2) {
        const ids = sheetDe.getRange(2, 1, deLastRow - 1, 1).getDisplayValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]).trim() === maDe) {
            foundRow = i + 2;
            break;
          }
        }
      }

      const questions = payload.questions || [];
      if (foundRow > 0) {
        if (payload.tenDe) sheetDe.getRange(foundRow, 2).setValue(payload.tenDe);
        if (payload.chuyenDe) sheetDe.getRange(foundRow, 3).setValue(payload.chuyenDe);
        if (questions.length > 0) sheetDe.getRange(foundRow, 4).setValue(questions.length);
        if (payload.thoiGian) sheetDe.getRange(foundRow, 5).setValue(payload.thoiGian);
        if (pdfDePreviewUrl) sheetDe.getRange(foundRow, 6).setValue(pdfDePreviewUrl);
        if (pdfDapAnPreviewUrl) sheetDe.getRange(foundRow, 7).setValue(pdfDapAnPreviewUrl);
        sheetDe.getRange(foundRow, 8).setValue(examFolder.getUrl());
        if (payload.videoId !== undefined) sheetDe.getRange(foundRow, 9).setValue(payload.videoId || "");
        if (payload.videoDesc !== undefined) sheetDe.getRange(foundRow, 13).setValue(payload.videoDesc || "");
      } else {
        sheetDe.appendRow([
          maDe,
          payload.tenDe || "",
          payload.chuyenDe || "Tổng hợp Ôn thi vào 10",
          questions.length,
          payload.thoiGian || 90,
          pdfDePreviewUrl,
          pdfDapAnPreviewUrl,
          examFolder.getUrl(),
          payload.videoId || "",
          payload.answerMode === "auto" ? "Tự động (Gemini AI)" : "Thủ công",
          new Date().toLocaleString("vi-VN"),
          "Đã tạo xong",
          payload.videoDesc || ""
        ]);
      }

      // Cập nhật đáp án chuẩn & mốc thời gian từng câu trong Sheet DapAnChuan
      if (questions.length > 0) {
        const sheetDA = ensureSheetWithHeaders(ss, "DapAnChuan", [
          "MaDe", "TenDe", "Phan", "CauSo", "ChuyenDeCau", "DapAnDung", "MocThoiGianGiay"
        ]);
        const daLastRow = sheetDA.getLastRow();
        if (daLastRow >= 2) {
          const daValues = sheetDA.getRange(2, 1, daLastRow - 1, 7).getValues();
          const keptRows = daValues.filter(function(r) { return String(r[0]).trim() !== maDe; });
          sheetDA.getRange(2, 1, daLastRow - 1, 7).clearContent();
          if (keptRows.length > 0) {
            sheetDA.getRange(2, 1, keptRows.length, 7).setValues(keptRows);
          }
        }
        const newDaRows = questions.map(function(q) {
          const ansStr = (typeof q.answer === "object") ? JSON.stringify(q.answer) : String(q.answer);
          return [
            maDe,
            payload.tenDe || "",
            "Phần " + q.part,
            q.num,
            q.topic || "",
            ansStr,
            Number(q.timestampSec) || 0
          ];
        });
        const insertStart = Math.max(2, sheetDA.getLastRow() + 1);
        sheetDA.getRange(insertStart, 1, newDaRows.length, 7).setValues(newDaRows);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        maDe: maDe,
        folderUrl: examFolder.getUrl(),
        pdfDePreviewUrl: pdfDePreviewUrl,
        pdfDapAnPreviewUrl: pdfDapAnPreviewUrl,
        trashedCount: trashLog.count,
        trashWarning: trashLog.errors.length > 0 ? trashLog.errors.join("; ") : ""
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 1b2. Xóa Đề thi khỏi DanhSachDe, DapAnChuan và đưa thư mục/file trên Drive vào Thùng rác
    if (action === "DELETE_EXAM_FROM_DRIVE_AND_SHEET") {
      const maDe = String(payload.maDe || "").trim();
      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      const examFolder = findExamFolderByCode(rootFolder, payload.driveFolderUrl, maDe);
      if (examFolder) {
        try { examFolder.setTrashed(true); } catch (e) {}
      } else {
        const fid1 = extractDriveFileIdFromUrl(payload.pdfDeDriveId);
        const fid2 = extractDriveFileIdFromUrl(payload.pdfDapAnDriveId);
        if (fid1) trashDriveFileByIdSafe(fid1, null);
        if (fid2 && fid2 !== fid1) trashDriveFileByIdSafe(fid2, null);
      }

      const sheetDe = ss.getSheetByName("DanhSachDe");
      if (sheetDe && maDe && sheetDe.getLastRow() >= 2) {
        const ids = sheetDe.getRange(2, 1, sheetDe.getLastRow() - 1, 1).getDisplayValues();
        for (let i = ids.length - 1; i >= 0; i--) {
          if (String(ids[i][0]).trim() === maDe) {
            sheetDe.deleteRow(i + 2);
          }
        }
      }

      const sheetDA = ss.getSheetByName("DapAnChuan");
      if (sheetDA && maDe && sheetDA.getLastRow() >= 2) {
        const daIds = sheetDA.getRange(2, 1, sheetDA.getLastRow() - 1, 1).getDisplayValues();
        for (let i = daIds.length - 1; i >= 0; i--) {
          if (String(daIds[i][0]).trim() === maDe) {
            sheetDA.deleteRow(i + 2);
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 1c. Thêm Chuyên đề mới: Tải tài liệu (.PDF / .DOCX) lên Google Drive & ghi vào tab ChuyenDe
    if (action === "UPLOAD_TOPIC_TO_DRIVE_AND_SHEET") {
      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      const topicsParent = getOrCreateTopicsParentFolder(rootFolder);
      const maCD = String(payload.maCD || ("CD" + new Date().getTime())).trim();
      const title = String(payload.title || "ChuyenDe").trim();
      const description = String(payload.description || "").trim();
      const videoUrl = String(payload.videoUrl || "").trim();
      const createdAt = payload.createdAt || new Date().toLocaleDateString("vi-VN");

      let driveLink = normalizeDrivePreviewUrlGas(payload.driveLink || "");
      let folderUrl = "";
      let fileName = String(payload.fileName || "").trim();

      if (payload.fileTaiLieu && payload.fileTaiLieu.base64) {
        const topicFolder = topicsParent.createFolder(maCD + " - " + title);
        safeSetSharingAnyoneView(topicFolder);
        folderUrl = topicFolder.getUrl();
        fileName = payload.fileTaiLieu.name || ("TaiLieu_" + maCD + ".pdf");
        const savedInfo = saveUploadedFileAsPdfOnDrive(payload.fileTaiLieu, topicFolder, "ChuyenDe_" + maCD);
        driveLink = savedInfo.previewUrl;
      }

      const sheetCD = ensureSheetWithHeaders(ss, "ChuyenDe", [
        "MaCD", "TenChuyenDe", "MoTa", "LinkVideo_Youtube",
        "LinkTaiLieu_Drive", "ThuMucDrive_URL", "TenFileTaiLieu",
        "NgayTao", "TrangThai"
      ]);

      sheetCD.appendRow([
        maCD,
        title,
        description,
        videoUrl,
        driveLink,
        folderUrl,
        fileName,
        createdAt,
        "Đang hiển thị"
      ]);

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        maCD: maCD,
        driveLink: driveLink,
        driveFolderUrl: folderUrl,
        fileName: fileName,
        createdAt: createdAt
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 1d. Cập nhật Chuyên đề: Ghi đè thông tin & thay thế file tài liệu cũ trên Drive (đưa file cũ vào Thùng rác)
    if (action === "UPDATE_TOPIC_IN_DRIVE_AND_SHEET") {
      const maCD = String(payload.maCD || "").trim();
      if (!maCD) throw new Error("Thiếu mã chuyên đề cần cập nhật!");

      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      const topicsParent = getOrCreateTopicsParentFolder(rootFolder);
      const title = String(payload.title || "").trim();
      const description = String(payload.description || "").trim();
      const videoUrl = String(payload.videoUrl || "").trim();

      const oldDriveUrl = String(payload.oldDriveLink || payload.driveLink || "").trim();
      const oldFileId = extractDriveFileIdFromUrl(oldDriveUrl);
      let driveLink = normalizeDrivePreviewUrlGas(payload.driveLink || oldDriveUrl);
      let folderUrl = String(payload.driveFolderUrl || "").trim();
      let fileName = String(payload.fileName || "").trim();

      if (payload.fileTaiLieu && payload.fileTaiLieu.base64) {
        let topicFolder = findTopicFolderByCode(topicsParent, folderUrl, maCD);
        if (!topicFolder) {
          topicFolder = topicsParent.createFolder(maCD + " - " + (title || "ChuyenDe"));
          safeSetSharingAnyoneView(topicFolder);
        } else if (title) {
          try { topicFolder.setName(maCD + " - " + title); } catch (e) {}
        }
        folderUrl = topicFolder.getUrl();
        fileName = payload.fileTaiLieu.name || ("TaiLieu_" + maCD + ".pdf");

        const savedInfo = saveUploadedFileAsPdfOnDrive(payload.fileTaiLieu, topicFolder, "ChuyenDe_" + maCD);
        driveLink = savedInfo.previewUrl;

        const keepIds = [savedInfo.fileId];
        if (savedInfo.docxFileId) keepIds.push(savedInfo.docxFileId);
        if (oldFileId && keepIds.indexOf(oldFileId) === -1) {
          trashDriveFileByIdSafe(oldFileId, null);
        }
        const filesIter = topicFolder.getFiles();
        while (filesIter.hasNext()) {
          const f = filesIter.next();
          if (keepIds.indexOf(f.getId()) === -1 && !f.isTrashed()) {
            try { f.setTrashed(true); } catch (e) {}
          }
        }
      }

      const sheetCD = ensureSheetWithHeaders(ss, "ChuyenDe", [
        "MaCD", "TenChuyenDe", "MoTa", "LinkVideo_Youtube",
        "LinkTaiLieu_Drive", "ThuMucDrive_URL", "TenFileTaiLieu",
        "NgayTao", "TrangThai"
      ]);
      const lastRow = sheetCD.getLastRow();
      let foundRow = -1;
      if (lastRow >= 2) {
        const ids = sheetCD.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]).trim() === maCD) {
            foundRow = i + 2;
            break;
          }
        }
      }

      if (foundRow > 0) {
        if (title) sheetCD.getRange(foundRow, 2).setValue(title);
        sheetCD.getRange(foundRow, 3).setValue(description);
        sheetCD.getRange(foundRow, 4).setValue(videoUrl);
        sheetCD.getRange(foundRow, 5).setValue(driveLink);
        if (folderUrl) sheetCD.getRange(foundRow, 6).setValue(folderUrl);
        if (fileName) sheetCD.getRange(foundRow, 7).setValue(fileName);
        sheetCD.getRange(foundRow, 9).setValue("Đang hiển thị");
      } else {
        sheetCD.appendRow([
          maCD,
          title,
          description,
          videoUrl,
          driveLink,
          folderUrl,
          fileName,
          payload.createdAt || new Date().toLocaleDateString("vi-VN"),
          "Đang hiển thị"
        ]);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        maCD: maCD,
        driveLink: driveLink,
        driveFolderUrl: folderUrl,
        fileName: fileName
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 1e. Xóa Chuyên đề: Xóa dòng khỏi tab ChuyenDe & đưa thư mục/file tài liệu vào Thùng rác Drive
    if (action === "DELETE_TOPIC_FROM_DRIVE_AND_SHEET") {
      const maCD = String(payload.maCD || "").trim();
      const rootFolder = getOrCreateRootFolder(payload.driveRootFolderId || ROOT_DRIVE_FOLDER_ID);
      const topicsParent = getOrCreateTopicsParentFolder(rootFolder);
      const topicFolder = findTopicFolderByCode(topicsParent, payload.driveFolderUrl, maCD);
      if (topicFolder) {
        try { topicFolder.setTrashed(true); } catch (e) {}
      } else if (payload.driveLink) {
        const fid = extractDriveFileIdFromUrl(payload.driveLink);
        if (fid) trashDriveFileByIdSafe(fid, null);
      }

      const sheetCD = ss.getSheetByName("ChuyenDe");
      if (sheetCD && maCD && sheetCD.getLastRow() >= 2) {
        const lastRow = sheetCD.getLastRow();
        const ids = sheetCD.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
        for (let i = ids.length - 1; i >= 0; i--) {
          if (String(ids[i][0]).trim() === maCD) {
            sheetCD.deleteRow(i + 2);
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 2. Chuyển đổi file DOCX sang PDF Base64 để Gemini AI đọc bảng đáp án
    if (action === "CONVERT_DOCX_TO_PDF_BASE64") {
      const pdfBase64 = convertDocxBase64ToPdfBase64(payload.base64Data, payload.fileName || "DapAn.docx");
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        pdfBase64: pdfBase64
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 3a. Cập nhật hoạt động / đăng nhập của 1 học sinh (ghi đúng 1 dòng trong TaiKhoanHocSinh)
    if (action === "UPDATE_USER_ACTIVITY") {
      updateUserActivityInSheet(ss, payload);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3b. Nộp bài thi: Chỉ nối thêm 1 dòng vào KetQuaThi & cập nhật 1 dòng học sinh trong TaiKhoanHocSinh
    if (action === "SUBMIT_EXAM_RESULT") {
      if (payload.result) {
        appendResultToSheet(ss, payload.result);
      }
      if (payload.userUpdate) {
        updateUserActivityInSheet(ss, payload.userUpdate);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3c. Lưu cấu hình hệ thống vào tab CauHinh
    if (action === "SAVE_SETTINGS") {
      syncSettingsToSheet(ss, payload);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3d. Đồng bộ danh sách tài khoản học sinh vào tab TaiKhoanHocSinh
    if (action === "SYNC_USERS") {
      const usersList = Array.isArray(payload.users) ? payload.users : [];
      const existingResults = readResultsFromSheet(ss, usersList);
      syncUsersSheetFromArray(ss, usersList, existingResults);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3e. Đồng bộ danh sách bài học vào tab BaiHoc
    if (action === "SAVE_LESSONS") {
      syncLessonsToSheet(ss, Array.isArray(payload.lessons) ? payload.lessons : []);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3f. Đồng bộ danh sách chuyên đề vào tab ChuyenDe
    if (action === "SAVE_TOPICS") {
      syncTopicsSheetFromArray(ss, Array.isArray(payload.topics) ? payload.topics : []);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3. Lưu tương thích ngược (không dùng AppStateJSON)
    if (action === "SAVE_STATE") {
      writeAppStateToSheet(ss, payload);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 4. Tải trạng thái ứng dụng từ Sheet về Web
    if (action === "GET_STATE") {
      const data = readAppStateFromSheet(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        data: data
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: "Action không hợp lệ: " + action
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.message
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function safeSetSharingAnyoneView(driveItem) {
  if (!driveItem) return false;
  try {
    driveItem.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return true;
  } catch (errDriveApp) {
    try {
      const id = driveItem.getId();
      if (id) {
        const res = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "/permissions", {
          method: "post",
          contentType: "application/json",
          payload: JSON.stringify({ role: "reader", type: "anyone" }),
          headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true
        });
        const resCode = res.getResponseCode();
        if (resCode >= 200 && resCode < 300) return true;
      }
    } catch (errRest) {}
    Logger.log("Bỏ qua setSharing (thư mục cha đã chia sẻ hoặc bị giới hạn): " + errDriveApp.message);
    return false;
  }
}

function getOrCreateRootFolder(folderId) {
  try {
    if (folderId && String(folderId).trim() !== "") {
      return DriveApp.getFolderById(String(folderId).trim());
    }
  } catch (e) {}
  const folders = DriveApp.getFoldersByName("OnLuyenToanKHTN_KhoDe");
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder("OnLuyenToanKHTN_KhoDe");
}

function ensureSheetWithHeaders(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight("bold")
      .setBackground("#d9ead3");
  } else {
    // Bổ sung cột mới nếu sheet cũ thiếu cột ở cuối
    const existingCols = sheet.getLastColumn();
    if (existingCols < headers.length) {
      const missingHeaders = headers.slice(existingCols);
      sheet.getRange(1, existingCols + 1, 1, missingHeaders.length).setValues([missingHeaders])
        .setFontWeight("bold")
        .setBackground("#d9ead3");
    }
  }
  return sheet;
}

// Lưu file lên Drive: Nếu là PDF giữ nguyên; nếu là DOCX tự động chuyển sang PDF để hiển thị sắc nét
function saveUploadedFileAsPdfOnDrive(fileObj, targetFolder, defaultPrefix) {
  if (!fileObj || !fileObj.base64) {
    throw new Error("Dữ liệu tệp tải lên bị trống.");
  }
  const bytes = Utilities.base64Decode(fileObj.base64);
  const origName = fileObj.name || (defaultPrefix + ".pdf");
  const mime = fileObj.mimeType || "application/pdf";

  if (origName.toLowerCase().endsWith(".docx") || mime.indexOf("wordprocessingml") !== -1) {
    const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const docxBlob = Utilities.newBlob(bytes, docxMime, origName);
    const docxFile = targetFolder.createFile(docxBlob);

    const pdfName = origName.replace(/\.docx$/i, ".pdf");
    const pdfBlob = convertDocxBlobToPdfBlob(docxBlob, pdfName);
    const pdfFile = targetFolder.createFile(pdfBlob);
    safeSetSharingAnyoneView(pdfFile);
    const id = pdfFile.getId();
    return {
      fileId: id,
      docxFileId: docxFile.getId(),
      previewUrl: "https://drive.google.com/file/d/" + id + "/preview",
      viewUrl: pdfFile.getUrl()
    };
  }

  const blob = Utilities.newBlob(bytes, mime, origName);
  const created = targetFolder.createFile(blob);
  safeSetSharingAnyoneView(created);
  const id = created.getId();
  return {
    fileId: id,
    docxFileId: "",
    previewUrl: "https://drive.google.com/file/d/" + id + "/preview",
    viewUrl: created.getUrl()
  };
}

function convertDocxBlobToPdfBlob(docxBlob, pdfFileName) {
  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const url = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
  const metadata = {
    name: "Temp_" + new Date().getTime(),
    mimeType: MimeType.GOOGLE_DOCS
  };
  const boundary = "-------314159265358979323846";
  const bodyHeader = "--" + boundary + "\r\n" +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) + "\r\n" +
    "--" + boundary + "\r\n" +
    "Content-Type: " + docxMime + "\r\n\r\n";

  const payload = Utilities.newBlob(bodyHeader).getBytes()
    .concat(docxBlob.getBytes())
    .concat(Utilities.newBlob("\r\n--" + boundary + "--").getBytes());

  const res = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "multipart/related; boundary=" + boundary,
    payload: payload,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  const docJson = JSON.parse(res.getContentText());
  if (docJson.error) throw new Error("Lỗi chuyển DOCX: " + docJson.error.message);

  const tempFile = DriveApp.getFileById(docJson.id);
  try {
    const pdfBlob = tempFile.getAs(MimeType.PDF);
    if (pdfFileName) pdfBlob.setName(pdfFileName);
    return pdfBlob;
  } finally {
    try { tempFile.setTrashed(true); } catch (e) {}
  }
}

function convertDocxBase64ToPdfBase64(base64Data, fileName) {
  const decoded = Utilities.base64Decode(base64Data);
  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const blob = Utilities.newBlob(decoded, docxMime, fileName);
  const pdfBlob = convertDocxBlobToPdfBlob(blob, (fileName || "DapAn.docx").replace(/\.docx$/i, ".pdf"));
  return Utilities.base64Encode(pdfBlob.getBytes());
}

function capQuyenHeThong() {
  const root = getOrCreateRootFolder(ROOT_DRIVE_FOLDER_ID);
  const testFile = root.createFile("kiem_tra_quyen_xoa_tam.txt", "ok", MimeType.PLAIN_TEXT);
  const sharedOk = safeSetSharingAnyoneView(testFile);
  testFile.setTrashed(true);
  Logger.log("Đã xác nhận đủ quyền tạo & đưa tệp vào Thùng rác trong thư mục: " + root.getName() + " (setSharing: " + (sharedOk ? "OK" : "Bỏ qua an toàn") + ")");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log("Đã kết nối Google Sheet: " + ss.getName());
}
