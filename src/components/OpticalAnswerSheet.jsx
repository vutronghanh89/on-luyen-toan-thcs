import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Eraser,
  HelpCircle,
  Send,
  ShieldAlert,
  X,
  ArrowUpCircle
} from 'lucide-react';

const PART3_SYMBOLS = ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Chuẩn hóa chuỗi 4 cột OMR của Phần III thành giá trị số/chuỗi để hiển thị & chấm điểm
 */
export function colsToPart3Value(cols = ['', '', '', '']) {
  return (cols || ['', '', '', '']).map((c) => (c || '').trim()).join('');
}

/**
 * Chuyển chuỗi đáp án Phần III (VD: "-2,5" hoặc "2027") thành mảng 4 cột OMR
 */
export function valueToPart3Cols(val = '') {
  const clean = String(val ?? '').trim().slice(0, 4);
  const cols = ['', '', '', ''];
  for (let i = 0; i < clean.length; i++) {
    cols[i] = clean[i];
  }
  return cols;
}

/**
 * Kiểm tra quy cách tô 4 cột OMR ở Phần III
 * Trả về danh sách lỗi quy cách (nếu có)
 */
export function inspectPart3Columns(cols = ['', '', '', '']) {
  const c = [0, 1, 2, 3].map((i) => (cols[i] || '').trim());
  const nonEmptyIndices = c
    .map((val, idx) => (val !== '' ? idx : -1))
    .filter((idx) => idx !== -1);

  if (nonEmptyIndices.length === 0) {
    return { isEmpty: true, issues: [], assembled: '' };
  }

  const issues = [];
  const firstIdx = nonEmptyIndices[0];
  const lastIdx = nonEmptyIndices[nonEmptyIndices.length - 1];

  // 1. Tô lệch sang phải (bỏ trống cột 1 ở đầu)
  if (firstIdx > 0) {
    issues.push(
      `Đang bỏ trống cột 1 (tô lệch từ cột ${firstIdx + 1}). Quy chuẩn phiếu OMR phải tô bắt đầu từ cột 1 ngoài cùng bên trái.`
    );
  }

  // 2. Tô cách quãng (có cột trống xen giữa các cột đã tô)
  let hasGap = false;
  for (let i = firstIdx; i <= lastIdx; i++) {
    if (c[i] === '') {
      hasGap = true;
      break;
    }
  }
  if (hasGap) {
    issues.push(
      'Đang tô cách quãng (bỏ trống ô ở giữa). Các kí tự của đáp số phải được tô liền nhau.'
    );
  }

  // 3. Kiểm tra dấu trừ (-)
  const minusIndices = c
    .map((val, idx) => (val === '-' ? idx : -1))
    .filter((idx) => idx !== -1);
  if (minusIndices.length > 0) {
    if (minusIndices.length > 1 || minusIndices[0] !== 0) {
      issues.push('Dấu âm (-) chỉ được phép tô duy nhất ở cột 1 (đầu tiên bên trái).');
    }
    if (nonEmptyIndices.length === 1) {
      issues.push('Mới tô dấu âm (-), chưa tô chữ số đi kèm.');
    }
  }

  // 4. Kiểm tra dấu phẩy (,)
  const commaIndices = c
    .map((val, idx) => (val === ',' ? idx : -1))
    .filter((idx) => idx !== -1);
  if (commaIndices.length > 1) {
    issues.push('Có nhiều hơn 1 dấu phẩy (,) trong cùng một đáp số.');
  } else if (commaIndices.length === 1) {
    const cmIdx = commaIndices[0];
    if (cmIdx === firstIdx || (firstIdx === 0 && c[0] === '-' && cmIdx === 1)) {
      issues.push('Dấu phẩy (,) không được đứng ở đầu hoặc ngay sau dấu âm (-).');
    } else if (cmIdx === lastIdx) {
      issues.push('Dấu phẩy (,) đang đứng ở cuối mà chưa có chữ số thập phân phía sau.');
    }
  }

  const assembled = c.join('');
  return {
    isEmpty: false,
    issues,
    assembled
  };
}

/**
 * Kiểm tra toàn bộ phiếu tô trắc nghiệm OMR trước khi nộp bài
 */
export function validateOpticalSheet(questions = [], answers = {}, part3ColsMap = {}) {
  const missingPart1 = [];
  const missingPart2 = [];
  const missingPart3 = [];
  const formatErrorsPart3 = [];

  for (const q of questions) {
    if (q.part === 1) {
      const val = (answers[q.id] || '').trim();
      if (!val) {
        missingPart1.push(q);
      }
    } else if (q.part === 2) {
      const ansObj = typeof answers[q.id] === 'object' && answers[q.id] !== null ? answers[q.id] : {};
      const missingSubs = ['a', 'b', 'c', 'd'].filter((sub) => !ansObj[sub]);
      if (missingSubs.length > 0) {
        missingPart2.push({ question: q, missingSubs });
      }
    } else if (q.part === 3) {
      const cols = part3ColsMap[q.id] || valueToPart3Cols(answers[q.id] || '');
      const check = inspectPart3Columns(cols);
      if (check.isEmpty) {
        missingPart3.push(q);
      } else if (check.issues.length > 0) {
        formatErrorsPart3.push({
          question: q,
          issues: check.issues,
          assembled: check.assembled
        });
      }
    }
  }

  const totalWarnings =
    missingPart1.length +
    missingPart2.length +
    missingPart3.length +
    formatErrorsPart3.length;

  return {
    isValid: totalWarnings === 0,
    totalWarnings,
    missingPart1,
    missingPart2,
    missingPart3,
    formatErrorsPart3
  };
}

export default function OpticalAnswerSheet({
  questions = [],
  answers = {},
  onChangeAnswer,
  onSubmitExam,
  disabled = false
}) {
  // Lưu trạng thái 4 cột OMR riêng cho từng câu Phần III để giữ nguyên vị trí cột kể cả khi học sinh tô cách ô
  const [part3ColsState, setPart3ColsState] = useState(() => {
    const init = {};
    for (const q of questions) {
      if (q.part === 3) {
        init[q.id] = valueToPart3Cols(answers[q.id] || '');
      }
    }
    return init;
  });

  const [warningModal, setWarningModal] = useState(null);
  const [confirmCleanSubmit, setConfirmCleanSubmit] = useState(false);

  const part1Questions = useMemo(
    () => questions.filter((q) => q.part === 1).sort((a, b) => a.num - b.num),
    [questions]
  );
  const part2Questions = useMemo(
    () => questions.filter((q) => q.part === 2).sort((a, b) => a.num - b.num),
    [questions]
  );
  const part3Questions = useMemo(
    () => questions.filter((q) => q.part === 3).sort((a, b) => a.num - b.num),
    [questions]
  );

  // Thống kê tiến độ tô
  const stats = useMemo(() => {
    const p1Done = part1Questions.filter((q) => Boolean(answers[q.id])).length;
    let p2DoneSubs = 0;
    const p2TotalSubs = part2Questions.length * 4;
    for (const q of part2Questions) {
      const obj = answers[q.id] || {};
      for (const s of ['a', 'b', 'c', 'd']) {
        if (obj[s]) p2DoneSubs++;
      }
    }
    const p3Done = part3Questions.filter((q) => {
      const cols = part3ColsState[q.id] || valueToPart3Cols(answers[q.id] || '');
      return cols.some((c) => c !== '');
    }).length;

    return {
      p1Done,
      p1Total: part1Questions.length,
      p2DoneSubs,
      p2TotalSubs,
      p3Done,
      p3Total: part3Questions.length
    };
  }, [part1Questions, part2Questions, part3Questions, answers, part3ColsState]);

  // Xử lý chọn Phần I (bấm lại lần nữa để bỏ tô)
  const handleSelectPart1 = (qId, option) => {
    if (disabled) return;
    const current = answers[qId] || '';
    onChangeAnswer(qId, current === option ? '' : option);
  };

  // Xử lý chọn Phần II (bấm lại lần nữa để bỏ tô)
  const handleSelectPart2 = (qId, subKey, val) => {
    if (disabled) return;
    const prev = typeof answers[qId] === 'object' && answers[qId] !== null ? answers[qId] : {};
    const nextVal = prev[subKey] === val ? '' : val;
    onChangeAnswer(qId, {
      ...prev,
      [subKey]: nextVal
    });
  };

  // Xử lý tô 1 bóng ở cột colIdx (0..3) của Phần III
  const handleTogglePart3Bubble = (qId, colIdx, symbol) => {
    if (disabled) return;
    const currentCols = [...(part3ColsState[qId] || valueToPart3Cols(answers[qId] || ''))];
    currentCols[colIdx] = currentCols[colIdx] === symbol ? '' : symbol;
    setPart3ColsState((prev) => ({ ...prev, [qId]: currentCols }));
    onChangeAnswer(qId, colsToPart3Value(currentCols));
  };

  // Xử lý nhập nhanh bằng bàn phím cho Phần III -> tự động tô các bóng OMR tương ứng
  const handleQuickInputPart3 = (qId, rawText) => {
    if (disabled) return;
    const filtered = rawText
      .replace(/\./g, ',')
      .replace(/[^0-9,\-]/g, '')
      .slice(0, 4);
    const nextCols = valueToPart3Cols(filtered);
    setPart3ColsState((prev) => ({ ...prev, [qId]: nextCols }));
    onChangeAnswer(qId, filtered);
  };

  // Xóa sạch 4 cột của 1 câu Phần III
  const handleClearPart3Question = (qId) => {
    if (disabled) return;
    const emptyCols = ['', '', '', ''];
    setPart3ColsState((prev) => ({ ...prev, [qId]: emptyCols }));
    onChangeAnswer(qId, '');
  };

  // Kiểm tra phiếu trước khi nộp
  const handleTriggerSubmit = () => {
    if (disabled) return;
    const report = validateOpticalSheet(questions, answers, part3ColsState);
    if (!report.isValid) {
      setWarningModal(report);
    } else {
      setConfirmCleanSubmit(true);
    }
  };

  const scrollToQuestion = (qId) => {
    setWarningModal(null);
    setTimeout(() => {
      const el = document.getElementById(`omr-card-${qId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Thanh tiêu đề Phiếu tô OMR */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-10 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <CircleDot className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Phiếu Trả Lời Trắc Nghiệm (OMR)
              </h3>
              <p className="text-xs text-slate-500">
                Bấm vào ô tròn để tô đậm đáp án • Bấm lại lần nữa để tẩy/bỏ tô
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            {part1Questions.length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                P.I: {stats.p1Done}/{stats.p1Total}
              </span>
            )}
            {part2Questions.length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                P.II: {stats.p2DoneSubs}/{stats.p2TotalSubs} ý
              </span>
            )}
            {part3Questions.length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                P.III: {stats.p3Done}/{stats.p3Total}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Nội dung 3 phần phiếu tô */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-5">
        {/* ================= PHẦN I: TRẮC NGHIỆM 4 LỰA CHỌN ================= */}
        {part1Questions.length > 0 && (
          <section className="bg-white rounded-xl border-2 border-indigo-100 shadow-sm overflow-hidden">
            <div className="bg-indigo-600 text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (0,25 điểm/câu)
              </span>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                {stats.p1Done}/{stats.p1Total} câu
              </span>
            </div>

            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {part1Questions.map((q) => {
                const selected = answers[q.id] || '';
                return (
                  <div
                    key={q.id}
                    id={`omr-card-${q.id}`}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-indigo-50/60 border-indigo-300'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className="font-bold text-sm text-slate-800 min-w-[62px]">
                      Câu {q.num}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {['A', 'B', 'C', 'D'].map((opt) => {
                        const isChecked = selected === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={disabled}
                            onClick={() => handleSelectPart1(q.id, opt)}
                            title={`Câu ${q.num} - Chọn ${opt}`}
                            className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center border-2 transition-all select-none ${
                              isChecked
                                ? 'bg-indigo-600 border-indigo-700 text-white shadow-sm omr-bubble-active scale-105'
                                : 'bg-white border-slate-400 text-slate-700 hover:border-indigo-500 hover:bg-indigo-50'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= PHẦN II: TRẮC NGHIỆM ĐÚNG / SAI ================= */}
        {part2Questions.length > 0 && (
          <section className="bg-white rounded-xl border-2 border-emerald-100 shadow-sm overflow-hidden">
            <div className="bg-emerald-600 text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                PHẦN II. Câu trắc nghiệm đúng sai (Tối đa 1,0 điểm/câu)
              </span>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                {stats.p2DoneSubs}/{stats.p2TotalSubs} ý
              </span>
            </div>

            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {part2Questions.map((q) => {
                const subAns =
                  typeof answers[q.id] === 'object' && answers[q.id] !== null ? answers[q.id] : {};
                const completedCount = ['a', 'b', 'c', 'd'].filter((s) => Boolean(subAns[s])).length;

                return (
                  <div
                    key={q.id}
                    id={`omr-card-${q.id}`}
                    className={`rounded-xl border p-3 transition-colors ${
                      completedCount === 4
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                      <span className="font-bold text-sm text-slate-900">Câu {q.num}</span>
                      <div className="flex items-center gap-4 text-[11px] font-bold uppercase text-slate-500 pr-1">
                        <span className="w-8 text-center text-emerald-700">Đúng</span>
                        <span className="w-8 text-center text-rose-700">Sai</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {['a', 'b', 'c', 'd'].map((sub) => {
                        const val = subAns[sub] || '';
                        return (
                          <div
                            key={sub}
                            className="flex items-center justify-between py-0.5 px-1.5 rounded hover:bg-white/80"
                          >
                            <span className="text-sm font-semibold text-slate-700">
                              Ý {sub})
                            </span>
                            <div className="flex items-center gap-4">
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => handleSelectPart2(q.id, sub, 'True')}
                                title={`Câu ${q.num} ý ${sub}) - Đúng`}
                                className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center border-2 transition-all select-none ${
                                  val === 'True'
                                    ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm omr-bubble-active'
                                    : 'bg-white border-slate-400 text-slate-600 hover:border-emerald-500 hover:bg-emerald-50'
                                }`}
                              >
                                Đ
                              </button>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => handleSelectPart2(q.id, sub, 'False')}
                                title={`Câu ${q.num} ý ${sub}) - Sai`}
                                className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center border-2 transition-all select-none ${
                                  val === 'False'
                                    ? 'bg-rose-600 border-rose-700 text-white shadow-sm omr-bubble-active'
                                    : 'bg-white border-slate-400 text-slate-600 hover:border-rose-500 hover:bg-rose-50'
                                }`}
                              >
                                S
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= PHẦN III: TRẢ LỜI NGẮN (4 CỘT TÔ OMR) ================= */}
        {part3Questions.length > 0 && (
          <section className="bg-white rounded-xl border-2 border-amber-200 shadow-sm overflow-hidden">
            <div className="bg-amber-600 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                PHẦN III. Câu trắc nghiệm trả lời ngắn (0,5 điểm/câu • Tối đa 4 kí tự)
              </span>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                {stats.p3Done}/{stats.p3Total} câu
              </span>
            </div>

            <div className="bg-amber-50/80 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Quy tắc tô OMR Phần III:</strong> Tô các kí tự liền nhau bắt đầu từ{' '}
                <strong>Cột 1 (ngoài cùng bên trái)</strong>. Dấu âm (<code className="font-bold">-</code>) chỉ tô ở Cột 1; số thập phân dùng dấu phẩy (<code className="font-bold">,</code>).
              </span>
            </div>

            <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {part3Questions.map((q) => {
                const cols = part3ColsState[q.id] || valueToPart3Cols(answers[q.id] || '');
                const check = inspectPart3Columns(cols);
                const hasWarning = !check.isEmpty && check.issues.length > 0;

                return (
                  <div
                    key={q.id}
                    id={`omr-card-${q.id}`}
                    className={`rounded-xl border-2 p-3 transition-all ${
                      hasWarning
                        ? 'bg-rose-50/50 border-rose-300'
                        : !check.isEmpty
                        ? 'bg-amber-50/30 border-amber-300'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    {/* Header từng câu Phần III */}
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200">
                      <span className="font-bold text-sm text-slate-900">Câu {q.num}</span>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          disabled={disabled}
                          maxLength={4}
                          value={check.assembled}
                          onChange={(e) => handleQuickInputPart3(q.id, e.target.value)}
                          placeholder="Gõ nhanh..."
                          title="Nhập nhanh đáp số tối đa 4 kí tự (tự động tô bóng bên dưới)"
                          className="w-24 px-2 py-1 text-xs font-mono font-bold text-center bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        {!check.isEmpty && (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => handleClearPart3Question(q.id)}
                            title="Xóa hết các ô đã tô ở câu này"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          >
                            <Eraser className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 4 ô hiển thị kết quả từng cột phía trên lưới tô */}
                    <div className="grid grid-cols-4 gap-1.5 mb-2">
                      {[0, 1, 2, 3].map((colIdx) => (
                        <div
                          key={colIdx}
                          className="flex flex-col items-center bg-white border-2 border-slate-300 rounded-md py-1"
                        >
                          <span className="text-[10px] text-slate-400 font-semibold">
                            Cột {colIdx + 1}
                          </span>
                          <span className="text-base font-mono font-extrabold text-indigo-700 h-6 flex items-center justify-center">
                            {cols[colIdx] || '·'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Lưới 4 cột x 12 bóng tròn OMR */}
                    <div className="grid grid-cols-4 gap-1.5 bg-white p-2 rounded-lg border border-slate-200">
                      {[0, 1, 2, 3].map((colIdx) => (
                        <div
                          key={colIdx}
                          className="flex flex-col items-center gap-1 border-r last:border-r-0 border-slate-100"
                        >
                          {PART3_SYMBOLS.map((sym) => {
                            // Dấu âm '-' chỉ hợp lệ ở cột 1, nhưng vẫn hiển thị để nếu học sinh lỡ tô cột khác hệ thống sẽ cảnh báo
                            const isSelected = cols[colIdx] === sym;
                            return (
                              <button
                                key={sym}
                                type="button"
                                disabled={disabled}
                                onClick={() => handleTogglePart3Bubble(q.id, colIdx, sym)}
                                title={`Câu ${q.num} - Cột ${colIdx + 1}: kí tự "${sym}"`}
                                className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center border transition-all select-none ${
                                  isSelected
                                    ? 'bg-slate-900 border-slate-900 text-white shadow-sm omr-bubble-active scale-105'
                                    : 'bg-white border-slate-300 text-slate-700 hover:border-amber-500 hover:bg-amber-50'
                                }`}
                              >
                                {sym}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* Cảnh báo trực tiếp ngay trên thẻ câu nếu tô sai quy cách */}
                    {hasWarning && (
                      <div className="mt-2 p-2 rounded-lg bg-rose-100/90 border border-rose-300 text-[11px] text-rose-800 space-y-1">
                        <div className="font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span>Cảnh báo quy cách tô OMR:</span>
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {check.issues.map((msg, i) => (
                            <li key={i}>{msg}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Thanh chân trang Nộp bài */}
      <div className="bg-white border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shadow-inner">
        <div className="text-xs text-slate-600">
          Hệ thống sẽ tự động kiểm tra các câu bỏ trống & quy cách tô trước khi nộp.
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={handleTriggerSubmit}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-all disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>Nộp bài & Chấm điểm</span>
        </button>
      </div>

      {/* ================= MODAL CẢNH BÁO TRƯỚC KHI NỘP BÀI ================= */}
      {warningModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-amber-500 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <div>
                  <h3 className="font-bold text-base">
                    Kiểm tra lại phiếu tô trước khi nộp bài!
                  </h3>
                  <p className="text-xs text-amber-50">
                    Phát hiện {warningModal.totalWarnings} mục cần lưu ý có thể làm mất điểm đáng tiếc
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWarningModal(null)}
                className="p-1 rounded-lg hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-4 text-sm">
              {/* Nhóm 1: Lỗi tô sai quy cách Phần III */}
              {warningModal.formatErrorsPart3.length > 0 && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-2">
                  <div className="font-bold text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      Lỗi quy cách tô phiếu ở Phần III ({warningModal.formatErrorsPart3.length} câu):
                    </span>
                  </div>
                  <div className="space-y-2">
                    {warningModal.formatErrorsPart3.map((item) => (
                      <div
                        key={item.question.id}
                        className="bg-white rounded-lg p-2.5 border border-rose-200 flex items-start justify-between gap-2"
                      >
                        <div className="text-xs text-slate-700 space-y-1">
                          <div className="font-bold text-rose-700">
                            Phần III - Câu {item.question.num} (Đang tô: "{item.assembled}"):
                          </div>
                          <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                            {item.issues.map((err, idx) => (
                              <li key={idx}>{err}</li>
                            ))}
                          </ul>
                        </div>
                        <button
                          type="button"
                          onClick={() => scrollToQuestion(item.question.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold text-xs"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          <span>Sửa ngay</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Nhóm 2: Các câu/ý chưa tô */}
              {(warningModal.missingPart1.length > 0 ||
                warningModal.missingPart2.length > 0 ||
                warningModal.missingPart3.length > 0) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5">
                  <div className="font-bold text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Các câu / ý đang bỏ trống chưa tô:</span>
                  </div>

                  {warningModal.missingPart1.length > 0 && (
                    <div className="bg-white rounded-lg p-2.5 border border-amber-200 text-xs">
                      <span className="font-bold text-indigo-700">Phần I (Trắc nghiệm 4 lựa chọn): </span>
                      <span className="text-slate-700">
                        Chưa tô{' '}
                        {warningModal.missingPart1.map((q, idx) => (
                          <React.Fragment key={q.id}>
                            <button
                              type="button"
                              onClick={() => scrollToQuestion(q.id)}
                              className="underline font-bold text-indigo-600 hover:text-indigo-800"
                            >
                              Câu {q.num}
                            </button>
                            {idx < warningModal.missingPart1.length - 1 ? ', ' : ''}
                          </React.Fragment>
                        ))}
                      </span>
                    </div>
                  )}

                  {warningModal.missingPart2.length > 0 && (
                    <div className="bg-white rounded-lg p-2.5 border border-amber-200 text-xs space-y-1">
                      <div className="font-bold text-emerald-700">Phần II (Đúng / Sai):</div>
                      <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                        {warningModal.missingPart2.map(({ question, missingSubs }) => (
                          <li key={question.id}>
                            <button
                              type="button"
                              onClick={() => scrollToQuestion(question.id)}
                              className="underline font-bold text-emerald-700 hover:text-emerald-900"
                            >
                              Câu {question.num}
                            </button>
                            : chưa tô ý{' '}
                            <span className="font-semibold text-rose-600">
                              {missingSubs.map((s) => `${s})`).join(', ')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {warningModal.missingPart3.length > 0 && (
                    <div className="bg-white rounded-lg p-2.5 border border-amber-200 text-xs">
                      <span className="font-bold text-amber-800">Phần III (Trả lời ngắn): </span>
                      <span className="text-slate-700">
                        Chưa tô{' '}
                        {warningModal.missingPart3.map((q, idx) => (
                          <React.Fragment key={q.id}>
                            <button
                              type="button"
                              onClick={() => scrollToQuestion(q.id)}
                              className="underline font-bold text-amber-700 hover:text-amber-900"
                            >
                              Câu {q.num}
                            </button>
                            {idx < warningModal.missingPart3.length - 1 ? ', ' : ''}
                          </React.Fragment>
                        ))}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setWarningModal(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-sm transition-colors"
              >
                Quay lại kiểm tra & sửa bài
              </button>
              <button
                type="button"
                onClick={() => {
                  setWarningModal(null);
                  onSubmitExam();
                }}
                className="px-4 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold text-xs sm:text-sm transition-colors"
              >
                Vẫn nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL XÁC NHẬN KHI ĐÃ TÔ ĐỦ & ĐÚNG QUY CÁCH ================= */}
      {confirmCleanSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Xác nhận nộp bài thi
                </h3>
                <p className="text-xs text-slate-500">
                  Phiếu tô của em đã điền đầy đủ và đúng quy cách OMR.
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600">
              Sau khi nộp bài, hệ thống sẽ chấm điểm tự động, lưu kết quả lên Google Sheets và mở video hướng dẫn giải từng câu. Em chắc chắn muốn nộp bài chứ?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCleanSubmit(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm"
              >
                Xem lại bài
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCleanSubmit(false);
                  onSubmitExam();
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm"
              >
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
