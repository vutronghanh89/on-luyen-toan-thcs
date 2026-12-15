/**
 * Chuẩn hóa đáp án trả lời ngắn (Phần III) để so sánh chính xác
 * Hỗ trợ dấu phẩy ',', dấu chấm '.', khoảng trắng thừa, số 0 vô nghĩa
 */
export function normalizeShortAnswer(val) {
  if (val === null || val === undefined) return '';
  let s = String(val).trim().replace(/\s+/g, '');
  if (!s) return '';
  s = s.replace(/\./g, ',');
  return s;
}

/**
 * Chuyển đổi mảng 4 cột OMR của Phần III thành chuỗi giá trị máy quét đọc được
 * cols: mảng 4 phần tử, mỗi phần tử là ký tự ('-', ',', '0'..'9') hoặc ''
 */
export function parsePart3Columns(cols = ['', '', '', '']) {
  const safeCols = [0, 1, 2, 3].map((i) => (cols[i] ? String(cols[i]).trim() : ''));
  const rawJoined = safeCols.join('');
  const warnings = [];

  const nonEmptyIndices = safeCols
    .map((v, idx) => (v !== '' ? idx : -1))
    .filter((idx) => idx !== -1);

  if (nonEmptyIndices.length > 0) {
    const first = nonEmptyIndices[0];
    const last = nonEmptyIndices[nonEmptyIndices.length - 1];
    for (let i = first; i <= last; i++) {
      if (safeCols[i] === '') {
        warnings.push('Có ô trống xen giữa các cột đã tô (dễ bị máy quét đọc sai).');
        break;
      }
    }
  }

  // Kiểm tra vị trí dấu trừ '-'
  const minusIndices = safeCols
    .map((v, idx) => (v === '-' ? idx : -1))
    .filter((idx) => idx !== -1);
  if (minusIndices.length > 1) {
    warnings.push('Tô quá 1 dấu trừ (-).');
  } else if (minusIndices.length === 1) {
    const firstNonEmpty = nonEmptyIndices[0];
    if (minusIndices[0] !== firstNonEmpty) {
      warnings.push('Dấu trừ (-) phải đặt ở cột ngoài cùng bên trái của số.');
    }
    if (nonEmptyIndices.length === 1) {
      warnings.push('Mới tô dấu trừ (-), chưa tô chữ số.');
    }
  }

  // Kiểm tra vị trí dấu phẩy ','
  const commaIndices = safeCols
    .map((v, idx) => (v === ',' ? idx : -1))
    .filter((idx) => idx !== -1);
  if (commaIndices.length > 1) {
    warnings.push('Tô quá 1 dấu phẩy (,).');
  } else if (commaIndices.length === 1) {
    const cIdx = commaIndices[0];
    const firstNonEmpty = nonEmptyIndices[0];
    const lastNonEmpty = nonEmptyIndices[nonEmptyIndices.length - 1];
    if (cIdx === firstNonEmpty || cIdx === lastNonEmpty) {
      warnings.push('Dấu phẩy (,) không được nằm ở đầu hoặc cuối số.');
    } else if (cIdx > 0 && safeCols[cIdx - 1] === '-') {
      warnings.push('Sau dấu trừ (-) phải là chữ số trước khi đặt dấu phẩy (,).');
    }
  }

  return {
    value: rawJoined,
    warnings,
    isFilled: nonEmptyIndices.length > 0
  };
}

/**
 * Chuyển chuỗi đáp án (vd: "-3,5" hoặc "4050") thành mảng 4 cột OMR canh lề trái
 */
export function stringToPart3Columns(str) {
  const clean = normalizeShortAnswer(str).slice(0, 4);
  const cols = ['', '', '', ''];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '-' || ch === ',' || /^[0-9]$/.test(ch)) {
      cols[i] = ch;
    }
  }
  return cols;
}

/**
 * Tách đáp án chuẩn Phần II thành object { a: 'Đ'|'S', b: 'Đ'|'S', c: 'Đ'|'S', d: 'Đ'|'S' }
 * Hỗ trợ nhiều định dạng lưu trong Google Sheets:
 * - "a) Đúng, b) Sai, c) Đúng, d) Đúng"
 * - "Đ-S-Đ-Đ" hoặc "Đ S Đ Đ" hoặc "DSDD"
 */
export function parsePart2Key(rawKey) {
  const result = { a: '', b: '', c: '', d: '' };
  if (!rawKey) return result;
  const text = String(rawKey).trim();

  // Dạng "a) Đúng, b) Sai, c) Đúng, d) Đúng"
  const pairRegex = /([abcd])\s*[\)\.:\-]?\s*(Đúng|Sai|Đ|S)/gi;
  let match;
  let foundPair = false;
  while ((match = pairRegex.exec(text)) !== null) {
    foundPair = true;
    const sub = match[1].toLowerCase();
    const val = match[2].toUpperCase().startsWith('Đ') ? 'Đ' : 'S';
    result[sub] = val;
  }
  if (foundPair) return result;

  // Dạng "Đ-S-Đ-Đ" hoặc "DSDD"
  const tokens = text
    .toUpperCase()
    .replace(/ĐÚNG/g, 'Đ')
    .replace(/SAI/g, 'S')
    .replace(/[^ĐS]/g, '')
    .split('');
  ['a', 'b', 'c', 'd'].forEach((sub, idx) => {
    if (tokens[idx]) result[sub] = tokens[idx];
  });
  return result;
}

/**
 * Tính điểm chi tiết theo quy định Công văn 7991/BGDĐT-GDTrH:
 * - Phần I (12 câu): 0,25 điểm / câu đúng (tối đa 3,0đ)
 * - Phần II (4 câu): 1 ý đúng = 0,1đ; 2 ý = 0,25đ; 3 ý = 0,5đ; 4 ý = 1,0đ (tối đa 4,0đ)
 * - Phần III (6 câu): 0,5 điểm / câu đúng (tối đa 3,0đ)
 */
export function gradeOmrSubmission({ answers, answerKey }) {
  let diemPhanI = 0;
  let diemPhanII = 0;
  let diemPhanIII = 0;
  let soCauDung = 0;

  const details = {
    part1: {},
    part2: {},
    part3: {}
  };

  // Chấm Phần I
  const p1Key = answerKey?.part1 || {};
  const p1Ans = answers?.part1 || {};
  Object.keys(p1Key).forEach((qNum) => {
    const expected = String(p1Key[qNum] || '').trim().toUpperCase();
    const chosen = String(p1Ans[qNum] || '').trim().toUpperCase();
    const isCorrect = Boolean(expected) && chosen === expected;
    if (isCorrect) {
      diemPhanI += 0.25;
      soCauDung += 1;
    }
    details.part1[qNum] = { chosen, expected, isCorrect };
  });

  // Chấm Phần II
  const p2Key = answerKey?.part2 || {};
  const p2Ans = answers?.part2 || {};
  const p2ScoreTable = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };

  Object.keys(p2Key).forEach((qNum) => {
    const expectedObj =
      typeof p2Key[qNum] === 'string' ? parsePart2Key(p2Key[qNum]) : p2Key[qNum] || {};
    const chosenObj = p2Ans[qNum] || {};
    let correctSubCount = 0;
    const subResults = {};

    ['a', 'b', 'c', 'd'].forEach((sub) => {
      const exp = (expectedObj[sub] || '').toUpperCase();
      const chs = (chosenObj[sub] || '').toUpperCase();
      const ok = Boolean(exp) && chs === exp;
      if (ok) correctSubCount += 1;
      subResults[sub] = { chosen: chs, expected: exp, isCorrect: ok };
    });

    const pts = p2ScoreTable[correctSubCount] || 0;
    diemPhanII += pts;
    if (correctSubCount === 4) {
      soCauDung += 1;
    }
    details.part2[qNum] = {
      subResults,
      correctSubCount,
      points: pts,
      isFullCorrect: correctSubCount === 4
    };
  });

  // Chấm Phần III
  const p3Key = answerKey?.part3 || {};
  const p3Ans = answers?.part3 || {};
  Object.keys(p3Key).forEach((qNum) => {
    const expected = normalizeShortAnswer(p3Key[qNum]);
    const cols = Array.isArray(p3Ans[qNum]) ? p3Ans[qNum] : stringToPart3Columns(p3Ans[qNum]);
    const parsed = parsePart3Columns(cols);
    const chosen = normalizeShortAnswer(parsed.value);

    // So sánh cả chuỗi chuẩn hóa lẫn giá trị số (nếu hợp lệ) để tránh lệch -3,5 vs -3,50
    let isCorrect = false;
    if (expected && chosen && parsed.warnings.length === 0) {
      if (chosen === expected) {
        isCorrect = true;
      } else {
        const numChs = Number(chosen.replace(',', '.'));
        const numExp = Number(expected.replace(',', '.'));
        if (!Number.isNaN(numChs) && !Number.isNaN(numExp) && Math.abs(numChs - numExp) < 1e-9) {
          isCorrect = true;
        }
      }
    }

    if (isCorrect) {
      diemPhanIII += 0.5;
      soCauDung += 1;
    }
    details.part3[qNum] = {
      cols,
      chosen,
      expected,
      warnings: parsed.warnings,
      isCorrect
    };
  });

  const round2 = (n) => Math.round(n * 100) / 100;
  diemPhanI = round2(diemPhanI);
  diemPhanII = round2(diemPhanII);
  diemPhanIII = round2(diemPhanIII);
  const tongDiem = round2(diemPhanI + diemPhanII + diemPhanIII);

  return {
    diemPhanI,
    diemPhanII,
    diemPhanIII,
    tongDiem,
    soCauDung,
    tongSoCau:
      Object.keys(p1Key).length + Object.keys(p2Key).length + Object.keys(p3Key).length,
    details
  };
}
