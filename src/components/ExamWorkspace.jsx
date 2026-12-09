import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  FileText,
  Youtube,
  Maximize2,
  Minimize2,
  CheckSquare
} from 'lucide-react';
import OmrAnswerSheet from './OmrAnswerSheet.jsx';
import { gradeOmrSubmission } from '../utils/scoring.js';
import { callGasApi } from '../config/apiConfig.js';

export default function ExamWorkspace({
  exam,
  student,
  onBack,
  onExamSubmitted
}) {
  const [answers, setAnswers] = useState({
    part1: {},
    part2: {},
    part3: {}
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [gradeResult, setGradeResult] = useState(null);
  const [leftTab, setLeftTab] = useState('pdf'); // 'pdf' | 'video'
  const [videoStartSec, setVideoStartSec] = useState(0);
  const [activeVideoLabel, setActiveVideoLabel] = useState('');
  const [expandOmr, setExpandOmr] = useState(false);

  const totalDurationSec = (Number(exam?.ThoiGianLamBai) || 90) * 60;
  const [timeLeftSec, setTimeLeftSec] = useState(totalDurationSec);
  const startTimeRef = useRef(Date.now());

  // Đếm ngược thời gian làm bài
  useEffect(() => {
    if (isSubmitted) return;
    const timer = setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleConfirmSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isSubmitted]);

  const handleConfirmSubmit = async (autoSubmit = false) => {
    if (isSubmitted) return;
    if (!autoSubmit) {
      const ok = window.confirm(
        'Em có chắc chắn muốn nộp phiếu trả lời trắc nghiệm này không?'
      );
      if (!ok) return;
    }

    const result = gradeOmrSubmission({
      answers,
      answerKey: exam?.answerKey || { part1: {}, part2: {}, part3: {} }
    });

    setGradeResult(result);
    setIsSubmitted(true);

    const elapsedMin = Math.max(
      1,
      Math.round((Date.now() - startTimeRef.current) / 60000)
    );

    const submissionRecord = {
      MaKetQua: `KQ_${Date.now()}`,
      HoTenHocSinh: student?.HoTen || 'Học sinh',
      Lop: student?.Lop || '9A4',
      MaDe: exam?.MaDe || 'DE_SAMPLE',
      TenDe: exam?.TenDe || 'Đề luyện tập',
      DiemPhanI: result.diemPhanI,
      DiemPhanII: result.diemPhanII,
      DiemPhanIII: result.diemPhanIII,
      TongDiem: result.tongDiem,
      SoCauDung: result.soCauDung,
      TongSoCau: result.tongSoCau,
      ThoiGianLamPhut: elapsedMin,
      ThoiDiemNop: new Date().toLocaleString('vi-VN')
    };

    try {
      await callGasApi('submitExamResult', submissionRecord);
    } catch {
      // Vẫn lưu cục bộ nếu đang chạy offline
    }

    if (onExamSubmitted) {
      onExamSubmitted(submissionRecord);
    }
  };

  const handleReset = () => {
    setAnswers({ part1: {}, part2: {}, part3: {} });
    setGradeResult(null);
    setIsSubmitted(false);
    setTimeLeftSec(totalDurationSec);
    startTimeRef.current = Date.now();
    setLeftTab('pdf');
  };

  const handleJumpToVideo = (sec, label) => {
    setVideoStartSec(Math.max(0, Math.floor(sec)));
    setActiveVideoLabel(label || '');
    setLeftTab('video');
  };

  const youtubeEmbedUrl = exam?.VideoID_Youtube
    ? `https://www.youtube.com/embed/${exam.VideoID_Youtube}?start=${videoStartSec}&autoplay=1`
    : '';

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Thanh công cụ phòng thi */}
      <header className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-3 sticky top-0 z-20 shadow">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Danh sách đề</span>
          </button>
          <div>
            <h1 className="text-sm sm:text-base font-bold leading-tight">
              {exam?.TenDe}
            </h1>
            <p className="text-[11px] text-slate-300">
              Chuyên đề: {exam?.ChuyenDe || 'Tổng hợp'} • Thời gian:{' '}
              {exam?.ThoiGianLamBai || 90} phút
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpandOmr((v) => !v)}
          className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold transition"
        >
          {expandOmr ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Chia đôi Đề & Phiếu tô</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Phóng to Phiếu tô OMR</span>
            </>
          )}
        </button>
      </header>

      {/* Khu vực làm bài 2 cột */}
      <main className="flex-1 p-3 sm:p-4 max-w-[1600px] w-full mx-auto">
        <div
          className={`grid gap-4 items-start ${
            expandOmr ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* CỘT TRÁI: ĐỀ THI PDF HOẶC VIDEO CHỮA BÀI */}
          {!expandOmr && (
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLeftTab('pdf')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      leftTab === 'pdf'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Đề thi (PDF)</span>
                  </button>

                  {exam?.VideoID_Youtube && (
                    <button
                      type="button"
                      disabled={!isSubmitted}
                      onClick={() => setLeftTab('video')}
                      title={
                        isSubmitted
                          ? 'Xem video bài giảng chữa đề'
                          : 'Nộp phiếu xong sẽ mở khóa video chữa từng câu'
                      }
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        !isSubmitted
                          ? 'text-slate-400 cursor-not-allowed'
                          : leftTab === 'video'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                      }`}
                    >
                      <Youtube className="w-3.5 h-3.5" />
                      <span>
                        {isSubmitted
                          ? 'Video chữa chi tiết'
                          : 'Video chữa (Mở sau khi nộp)'}
                      </span>
                    </button>
                  )}
                </div>

                {activeVideoLabel && leftTab === 'video' && (
                  <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                    Đang xem: {activeVideoLabel}
                  </span>
                )}
              </div>

              <div className="h-[72vh] lg:h-[calc(100vh-140px)] bg-slate-200 relative">
                {leftTab === 'pdf' ? (
                  exam?.LinkFileDe_Drive ? (
                    <iframe
                      src={exam.LinkFileDe_Drive}
                      title={exam.TenDe}
                      className="w-full h-full border-0"
                      allow="autoplay"
                    />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-600">
                      <CheckSquare className="w-10 h-10 text-indigo-500 mb-2" />
                      <p className="font-bold text-sm">
                        Chế độ luyện tô Phiếu Trả Lời Trắc Nghiệm (OMR)
                      </p>
                      <p className="text-xs mt-1 max-w-md">
                        Học sinh đối chiếu đề giấy hoặc file PDF thầy phát và thực hành tô trực tiếp vào Phiếu trả lời trắc nghiệm ở cột bên phải.
                      </p>
                    </div>
                  )
                ) : (
                  <iframe
                    src={youtubeEmbedUrl}
                    title="Video chữa đề Toán THCS"
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                )}
              </div>
            </div>
          )}

          {/* CỘT PHẢI: PHIẾU TÔ TRẢ LỜI TRẮC NGHIỆM (OMR) */}
          <div className={expandOmr ? 'max-w-5xl mx-auto w-full' : 'lg:col-span-6'}>
            <OmrAnswerSheet
              studentInfo={student}
              examInfo={exam}
              answers={answers}
              onChangeAnswers={setAnswers}
              isSubmitted={isSubmitted}
              gradeResult={gradeResult}
              answerKey={exam?.answerKey}
              timeLeftSec={timeLeftSec}
              onSubmitExam={() => handleConfirmSubmit(false)}
              onResetExam={handleReset}
              onJumpToVideo={handleJumpToVideo}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
