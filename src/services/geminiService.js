// Dịch vụ kết nối trực tiếp Gemini API (chạy từ trình duyệt tĩnh GitHub / Cloudflare Pages)
const GEMINI_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

export function extractYouTubeId(urlOrId) {
  if (!urlOrId) return "";
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:v=|youtu\.be\/|youtube\.com\/embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : trimmed;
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

// Bộ phân tích timestamp cục bộ dự phòng (hoạt động ngay cả khi chưa nhập API Key)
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
        topic: topicMatch ? topicMatch[1].trim() : "Ôn luyện tổng hợp"
      });
    }
  }
  return parsed;
}

async function callGeminiRaw(apiKey, prompt, jsonMode = false) {
  let lastErr = null;
  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const body = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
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
        lastErr = new Error(data.error.message);
        continue;
      }
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (text) return text;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Không thể kết nối tới Gemini API.");
}

// 1. Dùng AI Gemini tách Timestamp & Chuyên đề từ mô tả YouTube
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
    const raw = await callGeminiRaw(apiKey.trim(), prompt, true);
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const arr = JSON.parse(cleaned);
    if (Array.isArray(arr) && arr.length > 0) return arr;
  } catch (e) {
    console.warn("Fallback sang bộ tách cục bộ:", e);
  }
  return parseTimestampsLocally(videoDesc);
}

// 2. Dùng AI Gemini nhận xét chi tiết bài làm của học sinh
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
    return await callGeminiRaw(apiKey.trim(), prompt, false);
  } catch (e) {
    return fallbackMsg;
  }
}
