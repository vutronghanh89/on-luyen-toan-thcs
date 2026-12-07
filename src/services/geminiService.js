// Dịch vụ kết nối trực tiếp Gemini API (hỗ trợ đọc trực tiếp PDF / Ảnh bảng đáp án + tách Timestamp + Nhận xét)
const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-flash-latest"];

export function extractYouTubeId(urlOrId) {
  if (!urlOrId) return "";
  const trimmed = String(urlOrId).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  // Hỗ trợ đầy đủ: youtube.com/live/ID, youtu.be/ID, watch?v=ID, embed/ID, shorts/ID và cả link bị lặp tiền tố
  const allMatches = [...trimmed.matchAll(/(?:v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|\/live\/|\/shorts\/|\/v\/)([a-zA-Z0-9_-]{11})/g)];
  if (allMatches.length > 0) {
    return allMatches[allMatches.length - 1][1];
  }
  return "";
}

export function normalizeDrivePreviewUrl(urlOrId) {
  if (!urlOrId) return "";
  const trimmed = urlOrId.trim();
  const match = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/) || trimmed.match(/id=([a-zA-Z0-9_-]+)/);
  const fileId = match ? match[1] : (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed) ? trimmed : "");
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/preview`;
  }
  return trimmed;
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Bộ phân tích timestamp cục bộ dự phòng
export function parseTimestampsLocally(description) {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const parsed = [];
  let currentPart = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/phần\s*iii|phần\s*3/i.test(line)) currentPart = 3;
    else if (/phần\s*ii|phần\s*2/i.test(line)) currentPart = 2;
    else if (/phần\s*i\b|phần\s*1\b/i.test(line)) currentPart = 1;

    const timeMatch = line.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    const qMatch = line.match(/câu\s*(\d+)/i);
    const topicMatch = line.match(/\(([^)]+)\)/);

    if (timeMatch && qMatch) {
      let seconds = 0;
      if (timeMatch[3] !== undefined) {
        seconds = parseInt(timeMatch[1], 10) * 3600 + parseInt(timeMatch[2], 10) * 60 + parseInt(timeMatch[3], 10);
      } else {
        seconds = parseInt(timeMatch[1], 10) * 60 + parseInt(timeMatch[2], 10);
      }
      parsed.push({
        part: currentPart,
        num: parseInt(qMatch[1], 10),
        timestampSec: seconds,
        topic: (topicMatch && !/^(trắc nghiệm|phần\s*[i123]|tự luận)/i.test(topicMatch[1].trim())) ? topicMatch[1].trim() : ""
      });
    }
  }
  return parsed;
}

async function discoverAvailableGeminiModels(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    const data = await res.json();
    if (!Array.isArray(data?.models)) return [];
    return data.models
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((name) => /gemini/i.test(name) && !/embedding|imagen|veo|aqa|tts/i.test(name))
      .sort((a, b) => (/flash/i.test(b) ? 1 : 0) - (/flash/i.test(a) ? 1 : 0));
  } catch (e) {
    return [];
  }
}

async function callGeminiParts(apiKey, parts, jsonMode = false) {
  let firstErr = null;
  let lastErr = null;
  const tried = new Set();

  const tryModel = async (model) => {
    tried.add(model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.1,
        ...(jsonMode ? { responseMimeType: "application/json" } : {})
      }
    };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.error) {
      const err = new Error(`[${model}] ${data.error.message}`);
      if (!firstErr) firstErr = err;
      lastErr = err;
      return "";
    }
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  };

  for (const model of GEMINI_MODELS) {
    try {
      const text = await tryModel(model);
      if (text) return text;
    } catch (e) {
      if (!firstErr) firstErr = e;
      lastErr = e;
    }
  }

  // Tự động dò danh sách model đang hoạt động trên tài khoản nếu các tên mặc định thay đổi
  const discovered = await discoverAvailableGeminiModels(apiKey);
  for (const model of discovered) {
    if (tried.has(model)) continue;
    try {
      const text = await tryModel(model);
      if (text) return text;
    } catch (e) {
      lastErr = e;
    }
  }

  throw firstErr || lastErr || new Error("Không thể kết nối tới Gemini API.");
}

// 1. Dùng Gemini AI đọc trực tiếp bảng đáp án từ file PDF / Ảnh (hoặc văn bản)
export async function extractAnswersFromFileWithAI(apiKey, fileObj, gasUrl = "") {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Vui lòng nhập Gemini API Key trong mục 'Tổng quan & API' trước khi dùng tính năng đọc đáp án tự động!");
  }
  if (!fileObj) {
    throw new Error("Vui lòng chọn File Đáp án (.pdf, .png, .jpg, hoặc .docx) trước!");
  }

  const prompt = `Bạn là trợ lý khảo thí môn Toán & KHTN THCS (GDPT 2018).
Hãy đọc kỹ BẢNG ĐÁP ÁN trong tệp đính kèm và trích xuất toàn bộ đáp án chuẩn theo cấu trúc đề thi 3 phần:
- Phần I (part = 1): Trắc nghiệm nhiều phương án lựa chọn (1 đáp án đúng: "A", "B", "C", hoặc "D").
- Phần II (part = 2): Trắc nghiệm Đúng / Sai, mỗi câu có 4 ý a, b, c, d. Trả về object {"a": "True"|"False", "b": "True"|"False", "c": "True"|"False", "d": "True"|"False"} (Đúng -> "True", Sai -> "False").
- Phần III (part = 3): Trả lời ngắn (giá trị số tối đa 4 ký tự, ví dụ: "13", "-2", "4.5", "0.25").

Trả về duy nhất đối tượng JSON hợp lệ theo đúng mẫu sau:
{
  "part1": [
    { "num": 1, "answer": "A", "topic": "Tên chuyên đề ngắn gọn" }
  ],
  "part2": [
    { "num": 1, "answer": { "a": "True", "b": "False", "c": "True", "d": "True" }, "topic": "Tên chuyên đề" }
  ],
  "part3": [
    { "num": 1, "answer": "13", "topic": "Tên chuyên đề" }
  ]
}`;

  const mime = fileObj.type || "";
  const isNativeGeminiFile = mime === "application/pdf" || mime.startsWith("image/");

  let rawText = "";
  if (isNativeGeminiFile) {
    const base64Data = await fileToBase64(fileObj);
    rawText = await callGeminiParts(
      apiKey.trim(),
      [
        { text: prompt },
        { inlineData: { mimeType: mime, data: base64Data } }
      ],
      true
    );
  } else if (gasUrl && gasUrl.trim()) {
    // Nếu là file .docx và có Google Apps Script Bridge, nhờ Apps Script chuyển DOCX -> PDF rồi đọc bằng Gemini
    const base64Data = await fileToBase64(fileObj);
    const convRes = await fetch(gasUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "CONVERT_DOCX_TO_PDF_BASE64",
        payload: { fileName: fileObj.name, base64Data }
      })
    });
    const convJson = await convRes.json();
    if (!convJson.success || !convJson.pdfBase64) {
      throw new Error("Không thể chuyển đổi file .docx sang PDF. Bạn hãy xuất file đáp án sang .pdf rồi tải lên nhé!");
    }
    rawText = await callGeminiParts(
      apiKey.trim(),
      [
        { text: prompt },
        { inlineData: { mimeType: "application/pdf", data: convJson.pdfBase64 } }
      ],
      true
    );
  } else {
    throw new Error("Trình duyệt đọc trực tiếp tốt nhất tệp .PDF hoặc ảnh chụp bảng đáp án (.PNG/.JPG). Nếu dùng .DOCX, hãy lưu sang PDF hoặc kết nối Google Apps Script ở mục Tổng quan & API!");
  }

  const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
  const parsed = JSON.parse(cleaned);
  return {
    part1: Array.isArray(parsed.part1) ? parsed.part1 : [],
    part2: Array.isArray(parsed.part2) ? parsed.part2 : [],
    part3: Array.isArray(parsed.part3) ? parsed.part3 : []
  };
}

// 2. Dùng AI Gemini tách Timestamp & Chuyên đề từ mô tả YouTube
export async function parseTimestampsWithAI(apiKey, videoDesc) {
  if (!apiKey || !apiKey.trim()) {
    return parseTimestampsLocally(videoDesc);
  }
  const prompt = `Bạn là trợ lý giáo viên Toán THCS. Hãy phân tích đoạn mô tả mốc thời gian video YouTube dưới đây thành mảng JSON chuẩn xác.
Mỗi phần tử gồm:
- "part": số nguyên (1 là Phần I trắc nghiệm 4 lựa chọn, 2 là Phần II đúng/sai, 3 là Phần III trả lời ngắn)
- "num": số thứ tự câu trong phần đó (số nguyên)
- "timestampSec": tổng số giây tính từ đầu video (số nguyên)
- "topic": tên chuyên đề ngắn gọn (chuỗi tiếng Việt)

Văn bản mô tả:
${videoDesc}`;

  try {
    const raw = await callGeminiParts(apiKey.trim(), [{ text: prompt }], true);
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const arr = JSON.parse(cleaned);
    if (Array.isArray(arr) && arr.length > 0) return arr;
  } catch (e) {
    console.warn("Fallback sang bộ tách cục bộ:", e);
  }
  return parseTimestampsLocally(videoDesc);
}

// 3. Dùng AI Gemini nhận xét chi tiết bài làm của học sinh
export async function generateStudentAIFeedback(apiKey, resultRecord, wrongTopics) {
  const fallbackMsg = `• Điểm mạnh: Em đạt ${resultRecord.totalScore}/10 điểm (Phần I: ${resultRecord.scoreP1}đ, Phần II: ${resultRecord.scoreP2}đ, Phần III: ${resultRecord.scoreP3}đ). Tinh thần hoàn thành bài thi rất đáng khen!
• Điểm cần khắc phục: ${wrongTopics.length > 0 ? "Em còn sai ở các chuyên đề: " + wrongTopics.join(", ") + "." : "Em đã làm đúng toàn bộ các câu hỏi!"}
• Lời khuyên của thầy: Hãy bấm nút Video bên dưới từng câu làm sai để xem lại phương pháp giải chuẩn xác và làm lại các bài tập tương tự trong mục Học chuyên đề nhé!`;

  if (!apiKey || !apiKey.trim()) {
    return fallbackMsg;
  }

  const prompt = `Bạn là giáo viên Toán & KHTN THCS tận tâm tại Trường THCS Chấn Hưng. Hãy viết nhận xét ngắn gọn, ấm áp, khích lệ (khoảng 120-160 chữ) cho học sinh sau khi nộp bài:
- Đề thi: ${resultRecord.tenDe}
- Tổng điểm: ${resultRecord.totalScore}/10 (Phần I: ${resultRecord.scoreP1}đ, Phần II: ${resultRecord.scoreP2}đ, Phần III: ${resultRecord.scoreP3}đ)
- Số câu đúng: ${resultRecord.correctCount}, Số câu sai/chưa làm: ${resultRecord.wrongCount}
- Thời gian làm bài: ${resultRecord.durationMinutes} phút
- Các chuyên đề làm sai: ${wrongTopics.length > 0 ? wrongTopics.join(", ") : "Không có"}

Trình bày rõ 3 ý ngắn gọn bằng gạch đầu dòng:
1. Điểm mạnh
2. Kiến thức cần củng cố
3. Lời khuyên ôn tập cụ thể (nhắc em xem video chữa từng câu ngay bên dưới). Không dùng ký hiệu toán vượt cấp THPT.`;

  try {
    return await callGeminiParts(apiKey.trim(), [{ text: prompt }], false);
  } catch (e) {
    return fallbackMsg;
  }
}
