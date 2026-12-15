import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  PlayCircle,
  RotateCcw,
  Send,
  Clock,
  Award,
  Info
} from 'lucide-react';
import {
  parsePart3Columns,
  stringToPart3Columns,
  parsePart2Key
} from '../utils/scoring.js';

const PART3_ROWS = ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export default function OmrAnswerSheet({
  studentInfo = {},
  examInfo = {},
  answers,
  onChangeAnswers,
  isSubmitted = false,
  gradeResult = null,
  answerKey = null,
  timeLeftSec = 0,
  onSubmitExam,
  onResetExam,
  onJumpToVideo
}) {
  const part1Count = examInfo?.part1Count || 12;
  const part2Count = examInfo?.part2Count || 4;
  const part3Count = examInfo?.part3Count || 6;

  const formatTimer = (sec) => {
    const safe = Math.max(0, Number(sec) || 0);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Đếm tiến độ đã tô
  const filledPart1 = Array.from({ length: part1Count }, (_, i) => i + 1).filter(
    (q) => Boolean(answers?.part1?.[q])
  ).length;

  const filledPart2Sub = Array.from({ length: part2Count }, (_, i) => i + 1).reduce(
    (acc, q) => {
      const subObj = answers?.part2?.[q] || {};
      return acc + ['a', 'b', 'c', 'd'].filter((s) => Boolean(subObj[s])).length;
    },
    0
  );

  const filledPart3 = Array.from({ length: part3Count }, (_, i) => i + 1).filter((q) => {
    const cols = answers?.part3?.[q] || ['', '', '', ''];
    return parsePart3Columns(cols).isFilled;
  }).length;

  // Cập nhật Phần I
  const handleTogglePart1 = (qNum, option) => {
    if (isSubmitted) return;
    const current = answers?.part1?.[qNum] || '';
    const nextVal = current === option ? '' : option;
    onChangeAnswers({
      ...answers,
      part1: {
        ...(answers?.part1 || {}),
        [qNum]: nextVal
      }
    });
  };

  // Cập nhật Phần II
  const handleTogglePart2 = (qNum, subKey, val) => {
    if (isSubmitted) return;
    const prevQ = answers?.part2?.[qNum] || {};
    const nextVal = prevQ[subKey] === val ? '' : val;
    onChangeAnswers({
      ...answers,
      part2: {
        ...(answers?.part2 || {}),
        [qNum]: {
          ...prevQ,
          [subKey]: nextVal
        }
      }
    });
  };

  // Cập nhật Phần III theo từng ô tròn (cột 0..3, ký tự '-', ',', '0'..'9')
  const handleTogglePart3Bubble = (qNum, colIdx, charVal) => {
    if (isSubmitted) return;
    const prevCols = Array.isArray(answers?.part3?.[qNum])
      ? [...answers.part3[qNum]]
      : ['', '', '', ''];
    prevCols[colIdx] = prevCols[colIdx] === charVal ? '' : charVal;
    onChangeAnswers({
      ...answers,
      part3: {
        ...(answers?.part3 || {}),
        [qNum]: prevCols
      }
    });
  };

  // Cập nhật Phần III khi học sinh gõ nhanh ở hàng ô vuông trên đỉnh cột
  const handleQuickInputPart3 = (qNum, rawText) => {
    if (isSubmitted) return;
    const nextCols = stringToPart3Columns(rawText);
    onChangeAnswers({
      ...answers,
      part3: {
        ...(answers?.part3 || {}),
        [qNum]: nextCols
      }
    });
  };

  const renderPart1Row = (qNum) => {
    const selected = answers?.part1?.[qNum] || '';
    const detail = isSubmitted ? gradeResult?.details?.part1?.[qNum] : null;
    const expected = detail?.expected || answerKey?.part1?.[qNum] || '';
    const videoSec = examInfo?.timestamps?.part1?.[qNum];

    return (
      <div
        key={qNum}
        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-colors ${
          isSubmitted
            ? detail?.isCorrect
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-rose-50/70 border-rose-200'
            : selected
              ? 'bg-slate-50 border-slate-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-[54px]">
          <span className="font-mono font-bold text-xs text-slate-700 w-6">
            {String(qNum).padStart(2, '0')}.
          </span>
          {isSubmitted &&
            (detail?.isCorrect ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            ))}
        </div>

        <div className="flex items-center gap-2">
          {['A', 'B', 'C', 'D'].map((opt) => {
            const isChosen = selected === opt;
            const isRightAns = isSubmitted && expected === opt;

            let circleStyle =
              'border-rose-400 text-rose-600 bg-white hover:bg-rose-50';
            if (isSubmitted) {
              if (isChosen && isRightAns) {
                circleStyle =
                  'bg-emerald-600 border-emerald-700 text-white shadow-sm ring-2 ring-emerald-200';
              } else if (isChosen && !isRightAns) {
                circleStyle =
                  'bg-rose-600 border-rose-700 text-white shadow-sm ring-2 ring-rose-200';
              } else if (!isChosen && isRightAns) {
                circleStyle =
                  'bg-emerald-100 border-emerald-600 text-emerald-800 font-extrabold ring-2 ring-emerald-300';
              } else {
                circleStyle = 'border-slate-300 text-slate-400 bg-white';
              }
            } else if (isChosen) {
              circleStyle =
                'bg-slate-900 border-slate-900 text-white shadow-inner scale-105';
            }

            return (
              <button
                key={opt}
                type="button"
                disabled={isSubmitted}
                onClick={() => handleTogglePart1(qNum, opt)}
                title={`Câu ${qNum} - Phương án ${opt}`}
                className={`w-7 h-7 rounded-full border-[1.5px] font-bold text-xs flex items-center justify-center transition-all select-none ${circleStyle}`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {isSubmitted && typeof videoSec === 'number' && onJumpToVideo && (
          <button
            type="button"
            onClick={() => onJumpToVideo(videoSec, `Phần I - Câu ${qNum}`)}
            title="Xem video thầy chữa câu này"
            className="ml-1 text-indigo-600 hover:text-indigo-800 p-1 rounded hover:bg-indigo-50"
          >
            <PlayCircle className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border-2 border-slate-300 overflow-hidden">
      {/* HEADER PHIẾU TÔ CHUẨN BỘ GD&ĐT */}
      <div className="bg-gradient-to-r from-rose-50 via-white to-rose-50 border-b-2 border-rose-300 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-rose-600 text-white rounded">
                Phiếu Trả Lời Trắc Nghiệm (OMR)
              </span>
              <span className="text-xs font-semibold text-slate-500">
                Mẫu GDPT 2018 • 3 Dạng thức
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1">
              {examInfo?.TenDe || 'Đề Luyện Tập Toán THCS'}
            </h2>
            <p className="text-xs text-slate-600">
              Thí sinh:{' '}
              <strong className="text-slate-900">
                {studentInfo?.HoTen || 'Học sinh'}
              </strong>{' '}
              • Lớp:{' '}
              <strong className="text-slate-900">{studentInfo?.Lop || '9A'}</strong>{' '}
              • Trường:{' '}
              <strong className="text-slate-900">
                {studentInfo?.Truong || 'THCS Chấn Hưng'}
              </strong>
            </p>
          </div>

          {/* ĐỒNG HỒ & NÚT NỘP BÀI */}
          <div className="flex items-center gap-2">
            {!isSubmitted ? (
              <>
                <div
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-bold text-sm ${
                    timeLeftSec <= 300
                      ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                      : 'bg-slate-900 border-slate-800 text-amber-300'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{formatTimer(timeLeftSec)}</span>
                </div>
                <button
                  type="button"
                  onClick={onSubmitExam}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-xs sm:text-sm shadow-sm transition"
                >
                  <Send className="w-4 h-4" />
                  <span>Nộp phiếu</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onResetExam}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm lại đề</span>
              </button>
            )}
          </div>
        </div>

        {/* BẢNG TỔNG KẾT ĐIỂM KHI ĐÃ NỘP BÀI */}
        {isSubmitted && gradeResult && (
          <div className="mt-3 p-3 rounded-xl bg-emerald-950 text-white border border-emerald-700 grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
            <div className="col-span-2 sm:col-span-1 flex items-center gap-2 border-b sm:border-b-0 sm:border-r border-emerald-800 pb-2 sm:pb-0 pr-2">
              <Award className="w-7 h-7 text-amber-400 shrink-0" />
              <div>
                <div className="text-[11px] uppercase text-emerald-300 font-semibold">
                  Tổng điểm
                </div>
                <div className="text-xl font-extrabold text-amber-300 font-mono">
                  {gradeResult.tongDiem.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="text-center">
              <div className="text-[11px] text-emerald-300">Phần I (12 câu)</div>
              <div className="font-mono font-bold text-sm">
                {gradeResult.diemPhanI.toFixed(2)} đ
              </div>
            </div>
            <div className="text-center">
              <div className="text-[11px] text-emerald-300">Phần II (4 câu)</div>
              <div className="font-mono font-bold text-sm">
                {gradeResult.diemPhanII.toFixed(2)} đ
              </div>
            </div>
            <div className="text-center">
              <div className="text-[11px] text-emerald-300">Phần III (6 câu)</div>
              <div className="font-mono font-bold text-sm">
                {gradeResult.diemPhanIII.toFixed(2)} đ
              </div>
            </div>
            <div className="text-center">
              <div className="text-[11px] text-emerald-300">Trọn vẹn</div>
              <div className="font-mono font-bold text-sm text-emerald-200">
                {gradeResult.soCauDung}/{gradeResult.tongSoCau} câu
              </div>
            </div>
          </div>
        )}
      </div>

      {/* NỘI DUNG 3 PHẦN TRÊN PHIẾU */}
      <div className="p-3 sm:p-4 space-y-5 max-h-[calc(100vh-225px)] overflow-y-auto">
        {/* ================= PHẦN I ================= */}
        <section>
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-rose-200">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold uppercase text-rose-700 tracking-wide">
                Phần I. Trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)
              </h3>
              <p className="text-[11px] text-slate-500">
                Tô kín một ô tròn A, B, C hoặc D tương ứng (0,25 điểm/câu)
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Đã tô: {filledPart1}/{part1Count}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="space-y-1.5">
              {Array.from(
                { length: Math.ceil(part1Count / 2) },
                (_, i) => i + 1
              ).map((qNum) => renderPart1Row(qNum))}
            </div>
            <div className="space-y-1.5">
              {Array.from(
                { length: Math.floor(part1Count / 2) },
                (_, i) => Math.ceil(part1Count / 2) + i + 1
              ).map((qNum) => renderPart1Row(qNum))}
            </div>
          </div>
        </section>

        {/* ================= PHẦN II ================= */}
        <section>
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-rose-200">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold uppercase text-rose-700 tracking-wide">
                Phần II. Trắc nghiệm Đúng / Sai (4,0 điểm)
              </h3>
              <p className="text-[11px] text-slate-500">
                Mỗi câu chọn Đúng (Đ) hoặc Sai (S) cho từng ý a, b, c, d
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Đã tô: {filledPart2Sub}/{part2Count * 4} ý
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Array.from({ length: part2Count }, (_, i) => i + 1).map((qNum) => {
              const chosenObj = answers?.part2?.[qNum] || {};
              const detail = isSubmitted ? gradeResult?.details?.part2?.[qNum] : null;
              const rawKeyObj =
                typeof answerKey?.part2?.[qNum] === 'string'
                  ? parsePart2Key(answerKey.part2[qNum])
                  : answerKey?.part2?.[qNum] || {};
              const videoSec = examInfo?.timestamps?.part2?.[qNum];

              return (
                <div
                  key={qNum}
                  className="rounded-xl border border-slate-300 bg-slate-50/60 p-2.5"
                >
                  <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-200">
                    <span className="font-extrabold text-xs text-slate-800">
                      Câu {qNum}
                    </span>
                    <div className="flex items-center gap-2">
                      {isSubmitted && detail && (
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          +{detail.points}đ ({detail.correctSubCount}/4 ý)
                        </span>
                      )}
                      {isSubmitted &&
                        typeof videoSec === 'number' &&
                        onJumpToVideo && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToVideo(videoSec, `Phần II - Câu ${qNum}`)
                            }
                            className="text-indigo-600 hover:text-indigo-800"
                            title="Xem video chữa câu này"
                          >
                            <PlayCircle className="w-4 h-4" />
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="grid grid-cols-[34px_1fr_1fr] items-center text-[11px] font-bold text-slate-500 pb-1 text-center">
                    <span>Ý</span>
                    <span>Đúng</span>
                    <span>Sai</span>
                  </div>

                  <div className="space-y-1">
                    {['a', 'b', 'c', 'd'].map((sub) => {
                      const val = chosenObj[sub] || '';
                      const exp = detail?.subResults?.[sub]?.expected || rawKeyObj[sub] || '';
                      const isSubOk = detail?.subResults?.[sub]?.isCorrect;

                      return (
                        <div
                          key={sub}
                          className={`grid grid-cols-[34px_1fr_1fr] items-center py-1 px-1 rounded-lg ${
                            isSubmitted
                              ? isSubOk
                                ? 'bg-emerald-50'
                                : 'bg-rose-50'
                              : 'bg-white'
                          }`}
                        >
                          <span className="font-mono font-bold text-xs text-center text-slate-700">
                            {sub})
                          </span>

                          {['Đ', 'S'].map((opt) => {
                            const isChosen = val === opt;
                            const isRight = isSubmitted && exp === opt;

                            let btnClass =
                              'border-rose-400 text-rose-600 bg-white hover:bg-rose-50';
                            if (isSubmitted) {
                              if (isChosen && isRight) {
                                btnClass =
                                  'bg-emerald-600 border-emerald-700 text-white ring-2 ring-emerald-200';
                              } else if (isChosen && !isRight) {
                                btnClass =
                                  'bg-rose-600 border-rose-700 text-white ring-2 ring-rose-200';
                              } else if (!isChosen && isRight) {
                                btnClass =
                                  'bg-emerald-100 border-emerald-600 text-emerald-800 font-extrabold ring-2 ring-emerald-300';
                              } else {
                                btnClass =
                                  'border-slate-300 text-slate-400 bg-white';
                              }
                            } else if (isChosen) {
                              btnClass =
                                'bg-slate-900 border-slate-900 text-white scale-105';
                            }

                            return (
                              <div key={opt} className="flex justify-center">
                                <button
                                  type="button"
                                  disabled={isSubmitted}
                                  onClick={() =>
                                    handleTogglePart2(qNum, sub, opt)
                                  }
                                  className={`w-7 h-7 rounded-full border-[1.5px] text-xs font-bold flex items-center justify-center transition-all ${btnClass}`}
                                >
                                  {opt}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ================= PHẦN III: LƯỚI TÔ 4 CỘT CHUẨN PHIẾU THI ================= */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1 border-b border-rose-200">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold uppercase text-rose-700 tracking-wide">
                Phần III. Trắc nghiệm trả lời ngắn (3,0 điểm)
              </h3>
              <p className="text-[11px] text-slate-600 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  Tô từ trái sang phải (tối đa 4 ký tự gồm dấu{' '}
                  <strong className="font-mono">-</strong>, dấu{' '}
                  <strong className="font-mono">,</strong> và các chữ số{' '}
                  <strong className="font-mono">0–9</strong>).
                </span>
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Đã tô: {filledPart3}/{part3Count}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {Array.from({ length: part3Count }, (_, i) => i + 1).map((qNum) => {
              const cols = Array.isArray(answers?.part3?.[qNum])
                ? answers.part3[qNum]
                : ['', '', '', ''];
              const parsed = parsePart3Columns(cols);
              const detail = isSubmitted ? gradeResult?.details?.part3?.[qNum] : null;
              const expected = detail?.expected || answerKey?.part3?.[qNum] || '';
              const videoSec = examInfo?.timestamps?.part3?.[qNum];

              return (
                <div
                  key={qNum}
                  className={`rounded-xl border-2 p-2.5 transition-colors ${
                    isSubmitted
                      ? detail?.isCorrect
                        ? 'border-emerald-400 bg-emerald-50/40'
                        : 'border-rose-400 bg-rose-50/40'
                      : parsed.warnings.length > 0
                        ? 'border-amber-400 bg-amber-50/40'
                        : 'border-slate-300 bg-white'
                  }`}
                >
                  {/* Tiêu đề từng câu Phần III */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-extrabold text-xs px-2 py-0.5 rounded bg-rose-600 text-white">
                      Câu {qNum}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {!isSubmitted && (
                        <input
                          type="text"
                          maxLength={4}
                          value={parsed.value}
                          onChange={(e) =>
                            handleQuickInputPart3(qNum, e.target.value)
                          }
                          placeholder="Gõ nhanh"
                          title="Có thể gõ nhanh (VD: -3,5) hoặc bấm tô tròn bên dưới"
                          className="w-20 px-1.5 py-0.5 text-xs font-mono font-bold text-center border border-slate-300 rounded bg-slate-50 focus:bg-white focus:border-indigo-500 focus:outline-none"
                        />
                      )}
                      {isSubmitted &&
                        (detail?.isCorrect ? (
                          <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5" /> +0,5đ
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-rose-700 flex items-center gap-0.5">
                            <XCircle className="w-3.5 h-3.5" /> 0đ
                          </span>
                        ))}
                      {isSubmitted &&
                        typeof videoSec === 'number' &&
                        onJumpToVideo && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToVideo(videoSec, `Phần III - Câu ${qNum}`)
                            }
                            className="text-indigo-600 hover:text-indigo-800"
                            title="Xem video chữa câu này"
                          >
                            <PlayCircle className="w-4 h-4" />
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Hàng 4 ô vuông hiển thị ký tự đã tô của 4 cột */}
                  <div className="grid grid-cols-[26px_repeat(4,1fr)] gap-1 mb-1.5 items-center">
                    <span className="text-[10px] font-bold text-slate-400 text-center">
                      Ô
                    </span>
                    {[0, 1, 2, 3].map((colIdx) => (
                      <div
                        key={colIdx}
                        className="h-7 rounded border-2 border-rose-500 bg-rose-50/40 flex items-center justify-center font-mono font-extrabold text-sm text-slate-900"
                      >
                        {cols[colIdx] || ''}
                      </div>
                    ))}
                  </div>

                  {/* Lưới tô tròn 12 hàng ('-', ',', '0'..'9') x 4 cột */}
                  <div className="space-y-0.5 border-t border-slate-200 pt-1.5">
                    {PART3_ROWS.map((rowChar) => {
                      const isSymbolRow = rowChar === '-' || rowChar === ',';
                      return (
                        <div
                          key={rowChar}
                          className={`grid grid-cols-[26px_repeat(4,1fr)] gap-1 items-center py-[1px] ${
                            isSymbolRow ? 'bg-rose-50/50 rounded' : ''
                          }`}
                        >
                          <span className="font-mono font-bold text-[11px] text-center text-slate-600 select-none">
                            {rowChar}
                          </span>
                          {[0, 1, 2, 3].map((colIdx) => {
                            const isChecked = cols[colIdx] === rowChar;
                            // Cột 2,3,4 không nên tô dấu '-'
                            const isDisabledMinus =
                              rowChar === '-' && colIdx > 0;
                            // Cột 1 và cột 4 không nên tô dấu ','
                            const isDisabledComma =
                              rowChar === ',' && (colIdx === 0 || colIdx === 3);
                            const isBlocked =
                              isDisabledMinus || isDisabledComma;

                            return (
                              <div
                                key={colIdx}
                                className="flex justify-center items-center"
                              >
                                <button
                                  type="button"
                                  disabled={isSubmitted || isBlocked}
                                  onClick={() =>
                                    handleTogglePart3Bubble(
                                      qNum,
                                      colIdx,
                                      rowChar
                                    )
                                  }
                                  title={
                                    isBlocked
                                      ? `Cột ${colIdx + 1} không tô ký tự "${rowChar}"`
                                      : `Câu ${qNum} - Cột ${colIdx + 1}: ${rowChar}`
                                  }
                                  className={`w-5 h-5 rounded-full border text-[10px] font-mono font-bold flex items-center justify-center transition-all select-none ${
                                    isBlocked
                                      ? 'border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed opacity-40'
                                      : isChecked
                                        ? isSubmitted
                                          ? detail?.isCorrect
                                            ? 'bg-emerald-600 border-emerald-700 text-white'
                                            : 'bg-rose-600 border-rose-700 text-white'
                                          : 'bg-slate-900 border-slate-900 text-white scale-110 shadow-sm'
                                        : 'border-rose-400 text-rose-500 bg-white hover:bg-rose-50'
                                  }`}
                                >
                                  {rowChar}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>

                  {/* Thanh trạng thái giá trị máy quét đọc được & cảnh báo lỗi tô */}
                  <div className="mt-2 pt-1.5 border-t border-slate-200 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Máy đọc được:</span>
                      <span className="font-mono font-extrabold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                        {parsed.value || '(Trống)'}
                      </span>
                    </div>

                    {isSubmitted && !detail?.isCorrect && expected && (
                      <div className="mt-1 flex items-center justify-between text-emerald-700 font-bold">
                        <span>Đáp án chuẩn:</span>
                        <span className="font-mono bg-emerald-100 px-1.5 py-0.5 rounded">
                          {expected}
                        </span>
                      </div>
                    )}

                    {parsed.warnings.length > 0 && (
                      <div className="mt-1.5 p-1.5 rounded bg-amber-100/90 border border-amber-300 text-amber-900 flex items-start gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <span className="leading-tight">
                          {parsed.warnings[0]}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
