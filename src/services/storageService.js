const STORAGE_KEY = 'on_luyen_toan_thcs_state_v2';

export const DEFAULT_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbwbV3B3wwsPI7ifBWVcN5aQX2qM4W4TdqLBWssOWV-cghvaTY3tU273RUw4_nGR_CPx/exec';

export const DEFAULT_DRIVE_ROOT_FOLDER_ID = '1iWDXkW5Aynii_n0o2gKdnyGj4K5lUa6T';

/**
 * Tạo bộ khung 22 câu chuẩn cấu trúc đề thi vào 10 GDPT 2018 (12 câu P.I + 4 câu P.II + 6 câu P.III)
 */
export function createDefault22Questions(customAnswers = null) {
  const qs = [];
  for (let i = 1; i <= 12; i++) {
    const id = `P1_C${i}`;
    qs.push({
      id,
      part: 1,
      num: i,
      topic: customAnswers?.[id]?.topic || `Chuyên đề Phần I - Câu ${i}`,
      answer: customAnswers?.[id]?.answer || 'A',
      timestampSec: Number(customAnswers?.[id]?.timestampSec || 0)
    });
  }
  for (let i = 1; i <= 4; i++) {
    const id = `P2_C${i}`;
    qs.push({
      id,
      part: 2,
      num: i,
      topic: customAnswers?.[id]?.topic || `Chuyên đề Phần II - Câu ${i}`,
      answer: customAnswers?.[id]?.answer || {
        a: 'True',
        b: 'False',
        c: 'True',
        d: 'False'
      },
      timestampSec: Number(customAnswers?.[id]?.timestampSec || 0)
    });
  }
  for (let i = 1; i <= 6; i++) {
    const id = `P3_C${i}`;
    qs.push({
      id,
      part: 3,
      num: i,
      topic: customAnswers?.[id]?.topic || `Chuyên đề Phần III - Câu ${i}`,
      answer: String(customAnswers?.[id]?.answer ?? '0'),
      timestampSec: Number(customAnswers?.[id]?.timestampSec || 0)
    });
  }
  return qs;
}

export function getInitialAppState() {
  return {
    settings: {
      appTitle: 'Ôn luyện vào 10 Toán 9 & KHTN',
      schoolName: 'Trường THCS Chấn Hưng',
      geminiApiKey: '',
      gasApiUrl: DEFAULT_GAS_API_URL,
      driveRootFolderId: DEFAULT_DRIVE_ROOT_FOLDER_ID
    },
    users: [
      {
        id: 'TK001',
        username: 'admin',
        password: '260289',
        fullName: 'Thầy Vũ Trọng Hanh',
        role: 'ADMIN',
        studentClass: 'GV Toán - KHTN',
        school: 'THCS Chấn Hưng',
        phone: '0328634383',
        email: 'vutronghanh89@gmail.com',
        status: 'Hoạt động',
        createdAt: '12/07/2026 08:00',
        lastLoginAt: '',
        examsTakenCount: 0,
        activeMinutes: 0,
        loginCount: 0,
        highestScore: null
      },
      {
        id: 'TK002',
        username: 'hocsinh01',
        password: '123456',
        fullName: 'Nguyễn Văn B',
        role: 'STUDENT',
        studentClass: '9A4',
        school: 'THCS Chấn Hưng',
        phone: '',
        email: '',
        status: 'Hoạt động',
        createdAt: '12/07/2026 09:15',
        lastLoginAt: '',
        examsTakenCount: 0,
        activeMinutes: 0,
        loginCount: 0,
        highestScore: null
      }
    ],
    topics: [
      {
        id: 'CD1796662053895',
        title: 'Tổng ôn phương trình bậc hai và định lí Viète',
        description: 'Hệ thống kiến thức trọng tâm, các dạng bài tập thường gặp trong đề thi vào 10.',
        youtubeUrl: 'https://www.youtube.com/live/ONZ3SGrPmaY',
        driveFileUrl: 'https://drive.google.com/file/d/1anrhwuad26aPjy3ZiR91ano7S21zKb0e/preview',
        driveFolderUrl: '',
        fileName: 'Chuyên đề Phương trình bậc hai & Viète.pdf',
        createdAt: '08/12/2026',
        status: 'Đang hiển thị'
      }
    ],
    exams: [
      {
        id: 'DE1796648029146',
        code: 'DE1796648029146',
        title: 'Toán 9 - Cuối HKI - Đề số 1',
        topic: 'Tổng hợp Ôn thi vào 10',
        totalQuestions: 22,
        durationMinutes: 90,
        examDriveUrl: 'https://drive.google.com/file/d/1gxkZTxKtKlREdWudl13XfEnkWlRoV043/preview',
        answerDriveUrl: 'https://drive.google.com/file/d/1VDQff0cc3syqrFiskS4QNthD3FktW-29/preview',
        driveFolderUrl: 'https://drive.google.com/drive/folders/1DBUO1TybaEPRmFpxPEi3nLCT8_x8NPuf',
        youtubeVideoId: '',
        answerMode: 'Tự động (Gemini AI)',
        createdAt: '19:53:56 7/12/2026',
        status: 'Đã tạo xong',
        timestampNotes: '',
        questions: createDefault22Questions({
          P1_C1: { answer: 'C', topic: 'Căn bậc hai & căn bậc hai số học' },
          P1_C2: { answer: 'B', topic: 'Căn bậc ba' },
          P1_C3: { answer: 'A', topic: 'Tính giá trị căn thức bằng Casio' },
          P1_C4: { answer: 'A', topic: 'Điều kiện xác định của căn thức' },
          P1_C5: { answer: 'C', topic: 'Phương trình bậc nhất hai ẩn' },
          P1_C6: { answer: 'A', topic: 'Nghiệm của hệ phương trình' },
          P1_C7: { answer: 'D', topic: 'Giải hệ phương trình bậc nhất hai ẩn' },
          P1_C8: { answer: 'B', topic: 'Bất đẳng thức và tính chất' },
          P1_C9: { answer: 'B', topic: 'Tỉ số lượng giác của góc nhọn' },
          P1_C10: { answer: 'D', topic: 'Tính đối xứng của đường tròn' },
          P1_C11: { answer: 'C', topic: 'Vị trí tương đối của hai đường tròn' },
          P1_C12: { answer: 'D', topic: 'Tính chất tiếp tuyến đường tròn' },
          P2_C1: { answer: { a: 'False', b: 'False', c: 'True', d: 'True' }, topic: 'Rút gọn biểu thức chứa căn' },
          P2_C2: { answer: { a: 'True', b: 'True', c: 'True', d: 'False' }, topic: 'Giải bài toán bằng cách lập hệ phương trình' },
          P2_C3: { answer: { a: 'True', b: 'False', c: 'True', d: 'True' }, topic: 'Ứng dụng tỉ số lượng giác' },
          P2_C4: { answer: { a: 'True', b: 'False', c: 'False', d: 'True' }, topic: 'Tiếp tuyến và vị trí tương đối hai đường tròn' },
          P3_C1: { answer: '4', topic: 'Hệ phương trình bậc nhất hai ẩn' },
          P3_C2: { answer: '41', topic: 'Bất phương trình bậc nhất một ẩn' },
          P3_C3: { answer: '17', topic: 'Biến đổi căn thức' },
          P3_C4: { answer: '4050', topic: 'Giải bài toán thực tế' },
          P3_C5: { answer: '10,7', topic: 'Hệ thức lượng trong tam giác vuông' },
          P3_C6: { answer: '15', topic: 'Đường tròn và dây cung' }
        })
      }
    ],
    results: []
  };
}

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialAppState();
    const parsed = JSON.parse(raw);
    const base = getInitialAppState();
    return {
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
        gasApiUrl: parsed.settings?.gasApiUrl || base.settings.gasApiUrl,
        driveRootFolderId: parsed.settings?.driveRootFolderId || base.settings.driveRootFolderId
      },
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : base.users,
      topics: Array.isArray(parsed.topics) ? parsed.topics : base.topics,
      exams: Array.isArray(parsed.exams) && parsed.exams.length > 0 ? parsed.exams : base.exams,
      results: Array.isArray(parsed.results) ? parsed.results : []
    };
  } catch {
    return getInitialAppState();
  }
}

export function saveAppState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Không thể lưu localStorage:', err);
  }
}

export function resetAppState() {
  localStorage.removeItem(STORAGE_KEY);
  return getInitialAppState();
}

/**
 * Gọi Google Apps Script Web App bằng POST text/plain để tránh lỗi CORS preflight
 */
async function postToGas(gasApiUrl, payload) {
  if (!gasApiUrl) {
    throw new Error('Chưa cấu hình URL Google Apps Script.');
  }
  const response = await fetch(gasApiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Lỗi kết nối máy chủ Google (${response.status})`);
  }
  const data = await response.json();
  if (data && data.status === 'error') {
    throw new Error(data.message || 'Lỗi từ Google Apps Script.');
  }
  return data;
}

/**
 * Đồng bộ 2 chiều với Google Sheets (tải trạng thái mới nhất từ sheet AppStateJSON / các sheet dữ liệu)
 */
export async function syncWithGoogleSheets(gasApiUrl, localState = null, pushLocal = false) {
  const url = (gasApiUrl || DEFAULT_GAS_API_URL).trim();
  if (!url) return localState || loadAppState();

  if (pushLocal && localState) {
    const res = await postToGas(url, {
      action: 'saveState',
      state: localState
    });
    if (res?.state) {
      saveAppState(res.state);
      return res.state;
    }
    saveAppState(localState);
    return localState;
  }

  const res = await postToGas(url, { action: 'getState' });
  if (res?.state) {
    const base = getInitialAppState();
    const merged = {
      settings: {
        ...base.settings,
        ...(localState?.settings || {}),
        ...(res.state.settings || {}),
        geminiApiKey:
          res.state.settings?.geminiApiKey ||
          localState?.settings?.geminiApiKey ||
          base.settings.geminiApiKey,
        gasApiUrl: url
      },
      users: Array.isArray(res.state.users) && res.state.users.length > 0 ? res.state.users : base.users,
      topics: Array.isArray(res.state.topics) ? res.state.topics : base.topics,
      exams: Array.isArray(res.state.exams) && res.state.exams.length > 0 ? res.state.exams : base.exams,
      results: Array.isArray(res.state.results) ? res.state.results : []
    };
    saveAppState(merged);
    return merged;
  }

  return localState || loadAppState();
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Không đọc được tệp ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Tải file Đề & file Đáp án lên Google Drive thông qua Google Apps Script
 */
export async function uploadExamFilesToGoogleDrive({
  gasApiUrl,
  rootFolderId,
  examCode,
  examTitle,
  examFile,
  answerFile
}) {
  const url = (gasApiUrl || DEFAULT_GAS_API_URL).trim();
  const payload = {
    action: 'uploadExamFiles',
    rootFolderId: (rootFolderId || DEFAULT_DRIVE_ROOT_FOLDER_ID).trim(),
    examCode,
    examTitle,
    examFile: examFile
      ? {
          name: examFile.name,
          mimeType: examFile.type || 'application/pdf',
          base64: await fileToBase64(examFile)
        }
      : null,
    answerFile: answerFile
      ? {
          name: answerFile.name,
          mimeType: answerFile.type || 'application/pdf',
          base64: await fileToBase64(answerFile)
        }
      : null
  };

  return await postToGas(url, payload);
}

/**
 * Cập nhật lại file Đề hoặc Đáp án trên Google Drive
 */
export async function updateExamFilesInGoogleDrive({
  gasApiUrl,
  rootFolderId,
  examCode,
  examTitle,
  existingFolderUrl,
  examFile,
  answerFile
}) {
  const url = (gasApiUrl || DEFAULT_GAS_API_URL).trim();
  const payload = {
    action: 'updateExamFiles',
    rootFolderId: (rootFolderId || DEFAULT_DRIVE_ROOT_FOLDER_ID).trim(),
    examCode,
    examTitle,
    existingFolderUrl: existingFolderUrl || '',
    examFile: examFile
      ? {
          name: examFile.name,
          mimeType: examFile.type || 'application/pdf',
          base64: await fileToBase64(examFile)
        }
      : null,
    answerFile: answerFile
      ? {
          name: answerFile.name,
          mimeType: answerFile.type || 'application/pdf',
          base64: await fileToBase64(answerFile)
        }
      : null
  };

  return await postToGas(url, payload);
}

/**
 * Tải tài liệu chuyên đề lên Google Drive
 */
export async function uploadTopicFileToGoogleDrive({
  gasApiUrl,
  rootFolderId,
  topicId,
  topicTitle,
  topicFile
}) {
  const url = (gasApiUrl || DEFAULT_GAS_API_URL).trim();
  const payload = {
    action: 'uploadTopicFile',
    rootFolderId: (rootFolderId || DEFAULT_DRIVE_ROOT_FOLDER_ID).trim(),
    topicId,
    topicTitle,
    topicFile: topicFile
      ? {
          name: topicFile.name,
          mimeType: topicFile.type || 'application/pdf',
          base64: await fileToBase64(topicFile)
        }
      : null
  };

  return await postToGas(url, payload);
}

/**
 * Gọi Gemini AI để tự động bóc tách đáp án chuẩn & chuyên đề từ file đáp án PDF
 */
export async function extractAnswerKeyWithGemini({
  geminiApiKey,
  answerFile,
  timestampNotes = ''
}) {
  if (!geminiApiKey) {
    throw new Error('Vui lòng nhập Gemini API Key trong mục Cấu hình để dùng tính năng AI đọc đáp án tự động.');
  }
  if (!answerFile) {
    throw new Error('Vui lòng chọn file Đáp án để AI phân tích.');
  }

  const base64Data = await fileToBase64(answerFile);
  const prompt = `Bạn là chuyên gia khảo thí môn Toán THCS theo Chương trình GDPT 2018.
Hãy đọc tệp đáp án đính kèm và trích xuất chính xác đáp án chuẩn của toàn bộ đề thi (thường gồm 3 phần: Phần I 12 câu trắc nghiệm A/B/C/D; Phần II 4 câu Đúng/Sai mỗi câu 4 ý a,b,c,d; Phần III 6 câu trả lời ngắn).
Nếu có ghi chú mốc thời gian video YouTube sau đây, hãy ánh xạ đúng số giây (timestampSec) cho từng câu:
${timestampNotes || '(Không có ghi chú mốc thời gian)'}

Trả về DUY NHẤT một đối tượng JSON theo mẫu sau (không giải thích thêm):
{
  "questions": [
    { "id": "P1_C1", "part": 1, "num": 1, "topic": "Tên chuyên đề ngắn", "answer": "A", "timestampSec": 0 },
    { "id": "P2_C1", "part": 2, "num": 1, "topic": "Tên chuyên đề ngắn", "answer": { "a": "True", "b": "False", "c": "True", "d": "False" }, "timestampSec": 0 },
    { "id": "P3_C1", "part": 3, "num": 1, "topic": "Tên chuyên đề ngắn", "answer": "2027", "timestampSec": 0 }
  ]
}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    geminiApiKey.trim()
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: answerFile.type || 'application/pdf',
                data: base64Data
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Lỗi gọi Gemini AI (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('Gemini AI không tìm thấy danh sách câu hỏi hợp lệ trong file đáp án.');
  }
  return parsed.questions;
}

/**
 * Gọi Gemini AI nhận xét chi tiết bài làm của học sinh
 */
export async function generateAiStudentFeedback({
  geminiApiKey,
  studentName,
  examTitle,
  totalScore,
  questionDetails = []
}) {
  const wrongOnes = questionDetails.filter((q) => !q.isCorrect);
  if (!geminiApiKey) {
    if (wrongOnes.length === 0) {
      return `Chúc mừng ${studentName}! Em đã hoàn thành xuất sắc đề "${examTitle}" với điểm tối đa ${totalScore}/10. Hãy tiếp tục giữ vững phong độ nhé!`;
    }
    const topics = [...new Set(wrongOnes.map((w) => w.topic).filter(Boolean))];
    return `Lời khuyên của thầy: Em đạt ${totalScore}/10 điểm. Em cần xem lại ${wrongOnes.length} câu làm chưa chính xác, tập trung vào các chủ đề: ${topics.join(', ')}. Hãy bấm nút Video bên dưới từng câu làm sai để xem lại phương pháp giải chuẩn xác nhé!`;
  }

  const summaryLines = wrongOnes
    .map(
      (w) =>
        `- Phần ${w.part} Câu ${w.num} (${w.topic}): Chọn "${
          typeof w.userAnswer === 'object' ? JSON.stringify(w.userAnswer) : w.userAnswer || 'Bỏ trống'
        }", Đáp án đúng là "${
          typeof w.answer === 'object' ? JSON.stringify(w.answer) : w.answer
        }"`
    )
    .join('\n');

  const prompt = `Bạn là thầy giáo dạy Toán THCS tận tâm tại Trường THCS Chấn Hưng.
Học sinh: ${studentName} vừa làm xong đề "${examTitle}", đạt ${totalScore}/10 điểm.
Danh sách các câu làm sai/thiếu:
${summaryLines || 'Không có câu sai (đạt 10/10 điểm).'}

Hãy viết một đoạn nhận xét ngắn gọn (khoảng 4-5 câu), khích lệ tinh thần học sinh, chỉ rõ lỗ hổng kiến thức cần khắc phục và nhắc học sinh bấm nút Video bên dưới từng câu sai để xem lại bài giảng.`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      geminiApiKey.trim()
    )}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4 }
      })
    });
    if (!res.ok) throw new Error('AI feedback failed');
    const data = await res.json();
    return (
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'Hãy xem lại video hướng dẫn ở các câu làm sai để nắm chắc kiến thức nhé!'
    );
  } catch {
    return 'Hãy bấm nút Video bên dưới từng câu làm sai để xem lại phương pháp giải chuẩn xác và làm lại các bài tập tương tự trong mục Học chuyên đề nhé!';
  }
}
