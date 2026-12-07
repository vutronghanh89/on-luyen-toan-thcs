import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  BookOpen, CheckCircle2, Clock, FileText, GraduationCap, Key, LayoutDashboard,
  LogOut, Play, Plus, RefreshCw, Save, Search, Settings, ShieldCheck,
  Sparkles, Trash2, Trophy, Upload, UserCheck, Users, Video, X, AlertCircle,
  ChevronRight, Award, BarChart3, FolderOpen, Edit3, Eye, CloudUpload, Bot, Hand
} from "lucide-react";
import {
  loadAppState,
  saveAppState,
  resetAppState,
  syncWithGoogleSheets,
  uploadExamFilesToGoogleDrive,
  updateExamFilesInGoogleDrive
} from "./services/storageService";
import {
  extractYouTubeId,
  normalizeDrivePreviewUrl,
  parseTimestampsLocally,
  parseTimestampsWithAI,
  generateStudentAIFeedback,
  extractAnswersFromFileWithAI
} from "./services/geminiService";

function formatSeconds(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export default function App() {
  const [appState, setAppState] = useState(() => loadAppState());
  const [currentUser, setCurrentUser] = useState(null);
  const [toast, setToast] = useState(null);

  // Đăng nhập
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const initialSyncPromiseRef = useRef(null);
  const lastSyncAtRef = useRef(0);

  // Tab điều hướng
  const [adminTab, setAdminTab] = useState("overview");
  const [studentTab, setStudentTab] = useState("exams");

  // Modal Video YouTube
  const [videoModal, setVideoModal] = useState({ open: false, title: "", videoId: "", startSec: 0 });

  // Bài thi đang làm / kết quả của học sinh
  const [activeExam, setActiveExam] = useState(null);
  const [studentAnswers, setStudentAnswers] = useState({});
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [examStartTime, setExamStartTime] = useState(null);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [isGradingAI, setIsGradingAI] = useState(false);

  // Bài học / Chuyên đề đang xem của học sinh
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    saveAppState(appState);
  }, [appState]);

  // Tự động kéo dữ liệu mới nhất từ Google Sheets khi mở web (và tái sử dụng kết quả này khi bấm Đăng nhập)
  useEffect(() => {
    if (appState.settings.gasApiUrl) {
      const p = syncWithGoogleSheets(appState.settings.gasApiUrl, "GET_STATE", null, 7000).then((res) => {
        if (res && res.success && res.data) {
          lastSyncAtRef.current = Date.now();
          setAppState((prev) => ({
            ...res.data,
            exams: Array.isArray(res.data.exams)
              ? res.data.exams.map((ex) => ({
                  ...ex,
                  videoId: extractYouTubeId(ex.videoId || ex.videoUrl || "") || ex.videoId || ""
                }))
              : prev.exams,
            settings: { ...prev.settings, ...(res.data.settings || {}), gasApiUrl: prev.settings.gasApiUrl }
          }));
        }
        return res;
      }).finally(() => {
        if (initialSyncPromiseRef.current === p) {
          initialSyncPromiseRef.current = null;
        }
      });
      initialSyncPromiseRef.current = p;
    }
  }, []);

  const updateStateAndSync = (updater) => {
    setAppState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next.settings?.gasApiUrl) {
        const safePayload = {
          ...next,
          settings: { ...next.settings, geminiApiKey: "" }
        };
        syncWithGoogleSheets(next.settings.gasApiUrl, "SAVE_STATE", safePayload);
      }
      return next;
    });
  };

  // Đếm ngược thời gian làm bài
  useEffect(() => {
    if (!activeExam || submittedResult) return;
    if (timeLeftSec <= 0) {
      handleSubmitExam(true);
      return;
    }
    const timer = setInterval(() => {
      setTimeLeftSec((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam, timeLeftSec, submittedResult]);

  // Xử lý đăng nhập nhanh: tận dụng dữ liệu vừa tải lúc mở trang, tránh gọi trùng lặp gây chờ lâu
  const handleLogin = async (e) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      let latestState = appState;
      if (appState.settings.gasApiUrl) {
        let res = null;
        if (initialSyncPromiseRef.current) {
          res = await initialSyncPromiseRef.current;
        } else if (Date.now() - lastSyncAtRef.current > 15000) {
          res = await syncWithGoogleSheets(appState.settings.gasApiUrl, "GET_STATE", null, 5000);
        }
        if (res && res.success && res.data) {
          lastSyncAtRef.current = Date.now();
          latestState = {
            ...res.data,
            exams: Array.isArray(res.data.exams)
              ? res.data.exams.map((ex) => ({
                  ...ex,
                  videoId: extractYouTubeId(ex.videoId || ex.videoUrl || "") || ex.videoId || ""
                }))
              : appState.exams,
            settings: {
              ...appState.settings,
              ...(res.data.settings || {}),
              gasApiUrl: appState.settings.gasApiUrl
            }
          };
          setAppState(latestState);
        }
      }

      const u = latestState.users.find(
        (item) => item.username.trim().toLowerCase() === loginUsername.trim().toLowerCase() && item.password === loginPassword
      );
      if (!u) {
        setLoginError("Sai tên đăng nhập hoặc mật khẩu!");
        return;
      }
      if (u.status !== "Hoạt động") {
        setLoginError("Tài khoản của bạn đang bị khóa. Vui lòng liên hệ giáo viên!");
        return;
      }
      setLoginError("");
      const nowStr = new Date().toLocaleString("vi-VN");
      updateStateAndSync((prev) => ({
        ...prev,
        users: prev.users.map((item) => (item.id === u.id ? { ...item, lastLoginAt: nowStr } : item))
      }));
      setCurrentUser({ ...u, lastLoginAt: nowStr });
      setActiveExam(null);
      setSubmittedResult(null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveExam(null);
    setSubmittedResult(null);
    setLoginUsername("");
    setLoginPassword("");
  };

  const openVideoAt = (title, videoIdOrUrl, startSec = 0) => {
    const vid = extractYouTubeId(videoIdOrUrl);
    if (!vid) {
      showToast("Chưa gắn liên kết video YouTube cho mục này!", "error");
      return;
    }
    setVideoModal({ open: true, title, videoId: vid, startSec: Number(startSec) || 0 });
  };

  // Bắt đầu làm đề
  const handleStartExam = (exam) => {
    setActiveExam(exam);
    setStudentAnswers({});
    setSubmittedResult(null);
    setTimeLeftSec((exam.thoiGian || 90) * 60);
    setExamStartTime(Date.now());
  };

  // Nộp bài & Chấm điểm tự động 3 phần + AI nhận xét
  const handleSubmitExam = async (autoSubmit = false) => {
    if (!activeExam || isGradingAI) return;
    if (!autoSubmit) {
      const ok = window.confirm("Bạn chắc chắn muốn nộp bài thi ngay bây giờ?");
      if (!ok) return;
    }

    setIsGradingAI(true);
    let scoreP1 = 0;
    let scoreP2 = 0;
    let scoreP3 = 0;
    let correctCount = 0;
    let wrongCount = 0;
    const wrongTopicsSet = new Set();
    const questionDetails = [];

    for (const q of activeExam.questions) {
      const userAns = studentAnswers[q.id];
      let isCorrect = false;
      let earned = 0;

      if (q.part === 1) {
        isCorrect = userAns === q.answer;
        earned = isCorrect ? 0.25 : 0;
        scoreP1 += earned;
      } else if (q.part === 2) {
        const subKeys = ["a", "b", "c", "d"];
        let subRight = 0;
        subKeys.forEach((k) => {
          if (userAns && userAns[k] === q.answer[k]) subRight++;
        });
        if (subRight === 1) earned = 0.1;
        else if (subRight === 2) earned = 0.25;
        else if (subRight === 3) earned = 0.5;
        else if (subRight === 4) earned = 1.0;
        scoreP2 += earned;
        isCorrect = subRight === 4;
      } else if (q.part === 3) {
        const normUser = String(userAns || "").trim().replace(",", ".");
        const normKey = String(q.answer || "").trim().replace(",", ".");
        isCorrect = normUser !== "" && normUser === normKey;
        earned = isCorrect ? 0.5 : 0;
        scoreP3 += earned;
      }

      if (isCorrect) {
        correctCount++;
      } else {
        wrongCount++;
        if (q.topic) wrongTopicsSet.add(q.topic);
      }

      const subRightCount = q.part === 2
        ? ["a", "b", "c", "d"].filter((k) => userAns && userAns[k] === q.answer[k]).length
        : null;

      questionDetails.push({
        ...q,
        userAnswer: userAns || null,
        subRightCount,
        isCorrect,
        earned
      });
    }

    const totalScore = Math.round((scoreP1 + scoreP2 + scoreP3) * 100) / 100;
    const durationMinutes = Math.max(1, Math.round((Date.now() - (examStartTime || Date.now())) / 60000));
    const wrongTopics = Array.from(wrongTopicsSet);

    const baseResult = {
      id: "KQ_" + Date.now(),
      studentId: currentUser.id,
      studentName: currentUser.fullName,
      maDe: activeExam.maDe,
      tenDe: activeExam.tenDe,
      totalScore,
      scoreP1: Math.round(scoreP1 * 100) / 100,
      scoreP2: Math.round(scoreP2 * 100) / 100,
      scoreP3: Math.round(scoreP3 * 100) / 100,
      correctCount,
      wrongCount,
      durationMinutes,
      submittedAt: new Date().toLocaleString("vi-VN"),
      questionDetails
    };

    const aiFeedback = await generateStudentAIFeedback(
      appState.settings.geminiApiKey,
      baseResult,
      wrongTopics
    );

    const finalResult = { ...baseResult, aiFeedback };
    setSubmittedResult(finalResult);
    setIsGradingAI(false);

    updateStateAndSync((prev) => ({
      ...prev,
      results: [finalResult, ...prev.results],
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              examsCompleted: (u.examsCompleted || 0) + 1,
              totalTimeMinutes: (u.totalTimeMinutes || 0) + durationMinutes
            }
          : u
      )
    }));
    showToast("Đã nộp bài và lưu kết quả thành công!");
  };

  // =========================================================================
  // MÀN HÌNH ĐĂNG NHẬP
  // =========================================================================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-teal-50 to-sky-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-emerald-100 overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-8 text-white text-center">
            <div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner">
              <GraduationCap className="w-9 h-9 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">{appState.settings.appTitle}</h1>
            <p className="text-emerald-100 text-sm mt-1">{appState.settings.schoolName} • Hệ thống luyện thi chuẩn GDPT 2018</p>
          </div>

          <form onSubmit={handleLogin} className="p-8 space-y-5">
            {loginError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Tên đăng nhập</label>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Nhập tên tài khoản (VD: admin hoặc hocsinh01)"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Mật khẩu</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none transition"
              />
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold rounded-xl shadow-lg shadow-emerald-200 transition flex items-center justify-center gap-2"
            >
              {isLoggingIn ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  Đang đồng bộ & đăng nhập...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" />
                  Đăng nhập hệ thống
                </>
              )}
            </button>

            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
              <p className="font-semibold text-slate-600">Tài khoản trải nghiệm nhanh:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setLoginUsername("admin"); setLoginPassword("123456"); }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 font-medium"
                >
                  Giáo viên: admin / 123456
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginUsername("hocsinh01"); setLoginPassword("123456"); }}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 font-medium"
                >
                  Học sinh: hocsinh01 / 123456
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GIAO DIỆN QUẢN TRỊ GIÁO VIÊN (ADMIN)
  // =========================================================================
  if (currentUser.role === "ADMIN") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {toast && <ToastBanner toast={toast} />}

        <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-bold text-slate-900 leading-tight">{appState.settings.appTitle}</h1>
                <p className="text-xs text-emerald-700 font-medium">Quản trị viên: {currentUser.fullName}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${appState.settings.gasApiUrl ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                <span className={`w-2 h-2 rounded-full ${appState.settings.gasApiUrl ? "bg-emerald-500" : "bg-amber-500"}`} />
                {appState.settings.gasApiUrl ? "Đã nối Drive & Sheets" : "Chưa nối Drive & Sheets"}
              </span>
              <button
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 text-sm font-semibold flex items-center gap-1.5 transition"
              >
                <LogOut className="w-4 h-4" />
                Đăng xuất
              </button>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto border-t border-slate-100">
            {[
              { id: "overview", label: "Tổng quan & API", icon: LayoutDashboard },
              { id: "exams", label: "Quản lý Đề thi (Drive + AI)", icon: FileText },
              { id: "lessons", label: "Quản lý Bài học", icon: BookOpen },
              { id: "topics", label: "Quản lý Chuyên đề", icon: FolderOpen },
              { id: "students", label: "Tài khoản Học sinh", icon: Users },
              { id: "results", label: "Kết quả & Bảng điểm", icon: Trophy }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = adminTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setAdminTab(tab.id)}
                  className={`px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap flex items-center gap-2 transition ${
                    active
                      ? "border-emerald-600 text-emerald-700 bg-emerald-50/50"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
          {adminTab === "overview" && (
            <AdminOverviewTab
              appState={appState}
              setAppState={setAppState}
              updateStateAndSync={updateStateAndSync}
              showToast={showToast}
            />
          )}
          {adminTab === "exams" && (
            <AdminExamsTab
              appState={appState}
              updateStateAndSync={updateStateAndSync}
              showToast={showToast}
              openVideoAt={openVideoAt}
            />
          )}
          {adminTab === "lessons" && (
            <AdminLessonsTab
              appState={appState}
              updateStateAndSync={updateStateAndSync}
              showToast={showToast}
              openVideoAt={openVideoAt}
            />
          )}
          {adminTab === "topics" && (
            <AdminTopicsTab
              appState={appState}
              updateStateAndSync={updateStateAndSync}
              showToast={showToast}
              openVideoAt={openVideoAt}
            />
          )}
          {adminTab === "students" && (
            <AdminStudentsTab
              appState={appState}
              setAppState={setAppState}
              updateStateAndSync={updateStateAndSync}
              showToast={showToast}
            />
          )}
          {adminTab === "results" && (
            <AdminResultsTab appState={appState} />
          )}
        </main>

        <VideoModal modal={videoModal} onClose={() => setVideoModal({ ...videoModal, open: false })} />
      </div>
    );
  }

  // =========================================================================
  // GIAO DIỆN HỌC SINH (STUDENT)
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {toast && <ToastBanner toast={toast} />}

      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">{appState.settings.appTitle}</h1>
              <p className="text-xs text-slate-500">
                Học sinh: <span className="font-semibold text-teal-700">{currentUser.fullName}</span> • Lớp {currentUser.studentClass}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 text-sm font-semibold flex items-center gap-1.5 transition"
          >
            <LogOut className="w-4 h-4" />
            Đăng xuất
          </button>
        </div>

        {!activeExam && (
          <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto border-t border-slate-100">
            {[
              { id: "exams", label: "Thi thử & Luyện đề", icon: FileText },
              { id: "lessons", label: "Học bài mới", icon: BookOpen },
              { id: "topics", label: "Học chuyên đề", icon: FolderOpen },
              { id: "history", label: "Lịch sử làm bài", icon: Trophy }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = studentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setStudentTab(tab.id);
                    setSelectedLesson(null);
                    setSelectedTopic(null);
                  }}
                  className={`px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap flex items-center gap-2 transition ${
                    active
                      ? "border-teal-600 text-teal-700 bg-teal-50/50"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
        {activeExam ? (
          <StudentExamWorkspace
            exam={appState.exams.find((e) => e.maDe === activeExam.maDe) || activeExam}
            studentAnswers={studentAnswers}
            setStudentAnswers={setStudentAnswers}
            timeLeftSec={timeLeftSec}
            submittedResult={submittedResult}
            isGradingAI={isGradingAI}
            onSubmit={() => handleSubmitExam(false)}
            onExit={() => {
              setActiveExam(null);
              setSubmittedResult(null);
            }}
            openVideoAt={openVideoAt}
          />
        ) : (
          <>
            {studentTab === "exams" && (
              <div className="space-y-5">
                <div className="bg-gradient-to-r from-teal-600 to-emerald-600 rounded-2xl p-6 text-white shadow-md">
                  <h2 className="text-xl font-bold">Phòng Thi Thử Trực Tuyến Chuẩn Cấu Trúc GDPT 2018</h2>
                  <p className="text-teal-100 text-sm mt-1">
                    Xem đề PDF sắc nét bên trái, điền phiếu trả lời 3 phần bên phải. Nộp bài xong có ngay đáp án chi tiết, nhận xét của AI và video chữa từng câu!
                  </p>
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {appState.exams.map((exam) => (
                    <div key={exam.maDe} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                            {exam.chuyenDe}
                          </span>
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {exam.thoiGian} phút
                          </span>
                        </div>
                        <h3 className="font-bold text-slate-900 text-base leading-snug mb-2">{exam.tenDe}</h3>
                        <p className="text-xs text-slate-500 mb-4">
                          Số câu hỏi: {exam.questions.length} câu • Ngày tạo: {exam.ngayTao}
                        </p>
                      </div>

                      <button
                        onClick={() => handleStartExam(exam)}
                        className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition"
                      >
                        <Play className="w-4 h-4" /> Bắt đầu làm bài
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {studentTab === "lessons" && (
              <ResourceViewerSection
                title="Danh sách Bài học mới (Sách giáo khoa Kết nối tri thức)"
                items={appState.lessons}
                selectedItem={selectedLesson}
                setSelectedItem={setSelectedLesson}
                openVideoAt={openVideoAt}
              />
            )}

            {studentTab === "topics" && (
              <ResourceViewerSection
                title="Chuyên đề Ôn thi vào lớp 10"
                items={appState.topics}
                selectedItem={selectedTopic}
                setSelectedItem={setSelectedTopic}
                openVideoAt={openVideoAt}
              />
            )}

            {studentTab === "history" && (
              <StudentHistoryTab
                results={appState.results.filter((r) => r.studentId === currentUser.id)}
                exams={appState.exams}
                openVideoAt={openVideoAt}
              />
            )}
          </>
        )}
      </main>

      <VideoModal modal={videoModal} onClose={() => setVideoModal({ ...videoModal, open: false })} />
    </div>
  );
}

// =========================================================================
// CÁC COMPONENT CON CỦA ADMIN
// =========================================================================

function AdminOverviewTab({ appState, setAppState, updateStateAndSync, showToast }) {
  const [geminiKey, setGeminiKey] = useState(appState.settings.geminiApiKey || "");
  const [gasUrl, setGasUrl] = useState(appState.settings.gasApiUrl || "");
  const [driveRootId, setDriveRootId] = useState(appState.settings.driveRootFolderId || "1VfZjkzlqgpmdVrEOpsheLjICUp8mBn8Y");
  const [appTitle, setAppTitle] = useState(appState.settings.appTitle || "");
  const [isPulling, setIsPulling] = useState(false);

  const studentCount = appState.users.filter((u) => u.role === "STUDENT").length;
  const avgScore = useMemo(() => {
    if (appState.results.length === 0) return 0;
    const sum = appState.results.reduce((acc, r) => acc + (Number(r.totalScore) || 0), 0);
    return (sum / appState.results.length).toFixed(2);
  }, [appState.results]);

  const handleSaveSettings = (e) => {
    e.preventDefault();
    updateStateAndSync((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        appTitle,
        geminiApiKey: geminiKey.trim(),
        gasApiUrl: gasUrl.trim(),
        driveRootFolderId: driveRootId.trim()
      }
    }));
    showToast("Đã lưu cấu hình API & đồng bộ!");
  };

  const handlePullFromSheets = async () => {
    if (!gasUrl.trim()) {
      showToast("Vui lòng nhập URL Google Apps Script Web App trước!", "error");
      return;
    }
    setIsPulling(true);
    const res = await syncWithGoogleSheets(gasUrl.trim(), "GET_STATE");
    setIsPulling(false);
    if (res && res.success && res.data) {
      setAppState((prev) => ({
        ...res.data,
        settings: { ...prev.settings, ...(res.data.settings || {}), gasApiUrl: gasUrl.trim(), geminiApiKey: geminiKey.trim() }
      }));
      showToast("Đã tải dữ liệu mới nhất từ Google Sheets về máy!");
    } else {
      showToast("Chưa có dữ liệu trên Sheet hoặc URL Apps Script chưa đúng!", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Tổng số Học sinh" value={studentCount} color="emerald" />
        <StatCard icon={FileText} label="Kho Đề thi" value={appState.exams.length} color="sky" />
        <StatCard icon={BookOpen} label="Bài học & Chuyên đề" value={appState.lessons.length + appState.topics.length} color="amber" />
        <StatCard icon={Trophy} label="Điểm trung bình" value={`${avgScore} đ`} color="purple" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Cấu hình API Gemini, Google Drive & Google Sheets</h2>
          </div>
          {gasUrl.trim() && (
            <button
              type="button"
              onClick={handlePullFromSheets}
              disabled={isPulling}
              className="px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? "animate-spin" : ""}`} />
              {isPulling ? "Đang tải từ Sheets..." : "Đồng bộ từ Google Sheets"}
            </button>
          )}
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tên hệ thống hiển thị</label>
              <input
                type="text"
                value={appTitle}
                onChange={(e) => setAppTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Gemini API Key (Đọc bảng đáp án tự động & Nhận xét bài làm)
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                URL Google Apps Script Web App (<code className="text-emerald-700">Code.gs</code>) — Lưu file vào Drive & Ghi link vào Sheets
              </label>
              <input
                type="url"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                ID Thư mục Google Drive gốc lưu kho đề
              </label>
              <input
                type="text"
                value={driveRootId}
                onChange={(e) => setDriveRootId(e.target.value)}
                placeholder="1VfZjkzlqgpmdVrEOpsheLjICUp8mBn8Y"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl flex items-center gap-2 shadow-sm"
            >
              <Save className="w-4 h-4" /> Lưu cấu hình
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.confirm("Khôi phục toàn bộ dữ liệu về mặc định ban đầu?")) {
                  setAppState(resetAppState());
                  showToast("Đã khôi phục dữ liệu mẫu mặc định!");
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-rose-600 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Khôi phục dữ liệu mẫu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminExamsTab({ appState, updateStateAndSync, showToast, openVideoAt }) {
  const [showCreator, setShowCreator] = useState(false);
  const [tenDe, setTenDe] = useState("");
  const [chuyenDe, setChuyenDe] = useState("Tổng hợp Ôn thi vào 10");
  const [thoiGian, setThoiGian] = useState(90);

  // Chế độ nhập file: tải file từ máy tính lên Google Drive hoặc dán link sẵn
  const [fileDeObj, setFileDeObj] = useState(null);
  const [fileDapAnObj, setFileDapAnObj] = useState(null);
  const [pdfDeUrl, setPdfDeUrl] = useState("");
  const [pdfDapAnUrl, setPdfDapAnUrl] = useState("");

  // Chế độ tạo đáp án: 'auto' (Gemini AI đọc bảng đáp án) hoặc 'manual' (Thủ công)
  const [answerMode, setAnswerMode] = useState("auto");
  const [isReadingAI, setIsReadingAI] = useState(false);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);

  const [videoUrl, setVideoUrl] = useState("");
  const [videoDesc, setVideoDesc] = useState("");
  const [isParsingAI, setIsParsingAI] = useState(false);

  const [countP1, setCountP1] = useState(12);
  const [countP2, setCountP2] = useState(4);
  const [countP3, setCountP3] = useState(6);
  const [questions, setQuestions] = useState([]);

  // State cho Modal Cập nhật Đề thi
  const [editingExam, setEditingExam] = useState(null);
  const [editTenDe, setEditTenDe] = useState("");
  const [editThoiGian, setEditThoiGian] = useState(90);
  const [editVideoUrl, setEditVideoUrl] = useState("");
  const [editVideoDesc, setEditVideoDesc] = useState("");
  const [editFileDeObj, setEditFileDeObj] = useState(null);
  const [editFileDapAnObj, setEditFileDapAnObj] = useState(null);
  const [editReReadAI, setEditReReadAI] = useState(true);
  const [editQuestions, setEditQuestions] = useState([]);
  const [showEditAnswers, setShowEditAnswers] = useState(false);
  const [isUpdatingExam, setIsUpdatingExam] = useState(false);
  const [isEditParsingAI, setIsEditParsingAI] = useState(false);

  const openEditExamModal = (exam) => {
    setEditingExam(exam);
    setEditTenDe(exam.tenDe || "");
    setEditThoiGian(exam.thoiGian || 90);
    const cleanVid = extractYouTubeId(exam.videoId || "");
    setEditVideoUrl(cleanVid ? `https://www.youtube.com/watch?v=${cleanVid}` : "");
    setEditVideoDesc(exam.videoDesc || "");
    setEditFileDeObj(null);
    setEditFileDapAnObj(null);
    setEditReReadAI(true);
    setEditQuestions(JSON.parse(JSON.stringify(exam.questions || [])));
    setShowEditAnswers(false);
  };

  const applyParsedTimestampsToList = (baseList, parsedItems) => {
    if (!Array.isArray(parsedItems) || parsedItems.length === 0) return baseList;
    return baseList.map((q) => {
      const found = parsedItems.find((p) => p.part === q.part && p.num === q.num);
      if (!found) return q;
      return {
        ...q,
        timestampSec: Number(found.timestampSec) || 0,
        topic: found.topic ? found.topic : q.topic
      };
    });
  };

  const handleEditAutoParseTimestamps = async () => {
    if (!editVideoDesc.trim()) {
      showToast("Vui lòng dán nội dung mô tả mốc thời gian YouTube trước!", "error");
      return;
    }
    setIsEditParsingAI(true);
    try {
      const localParsed = parseTimestampsLocally(editVideoDesc);
      const parsed = localParsed.length > 0
        ? localParsed
        : await parseTimestampsWithAI(appState.settings.geminiApiKey, editVideoDesc);
      setEditQuestions((prev) => applyParsedTimestampsToList(prev, parsed));
      showToast(`Đã tách và gắn mốc thời gian cho ${parsed.length} câu!`);
    } catch (err) {
      showToast(err.message || "Lỗi tách mốc thời gian!", "error");
    } finally {
      setIsEditParsingAI(false);
    }
  };

  const handleUpdateExam = async (e) => {
    e.preventDefault();
    if (!editingExam) return;

    setIsUpdatingExam(true);
    try {
      // 1. Nguyên tắc: Ô nào có nhập/thay đổi -> ghi đè bản gốc; ô nào để trống -> giữ nguyên bản gốc
      const finalTenDe = editTenDe.trim() ? editTenDe.trim() : editingExam.tenDe;
      const parsedTime = Number(editThoiGian);
      const finalThoiGian = (String(editThoiGian).trim() !== "" && parsedTime > 0)
        ? parsedTime
        : (editingExam.thoiGian || 90);

      let finalVideoId = extractYouTubeId(editingExam.videoId || "");
      if (editVideoUrl.trim() !== "") {
        const extracted = extractYouTubeId(editVideoUrl);
        if (!extracted) {
          throw new Error("Link Video YouTube chưa đúng định dạng! Hãy dán link dạng https://youtu.be/... hoặc https://www.youtube.com/watch?v=...");
        }
        finalVideoId = extracted;
      }

      let updatedQuestions = [...editQuestions];

      // 2. Nếu tải file đáp án mới và bật tự động đọc lại bằng Gemini AI
      if (editFileDapAnObj && editReReadAI) {
        const parsed = await extractAnswersFromFileWithAI(
          appState.settings.geminiApiKey,
          editFileDapAnObj,
          appState.settings.gasApiUrl
        );
        const rebuilt = [];
        parsed.part1.forEach((item, idx) => {
          const num = Number(item.num) || idx + 1;
          const prevQ = updatedQuestions.find((q) => q.part === 1 && q.num === num);
          rebuilt.push({
            id: `P1_C${num}`,
            part: 1,
            num,
            topic: item.topic || prevQ?.topic || "Trắc nghiệm",
            answer: ["A", "B", "C", "D"].includes(String(item.answer).toUpperCase()) ? String(item.answer).toUpperCase() : "A",
            timestampSec: prevQ?.timestampSec || 0
          });
        });
        parsed.part2.forEach((item, idx) => {
          const num = Number(item.num) || idx + 1;
          const ans = item.answer || {};
          const prevQ = updatedQuestions.find((q) => q.part === 2 && q.num === num);
          rebuilt.push({
            id: `P2_C${num}`,
            part: 2,
            num,
            topic: item.topic || prevQ?.topic || "Đúng / Sai",
            answer: {
              a: ans.a === "False" || ans.a === false ? "False" : "True",
              b: ans.b === "False" || ans.b === false ? "False" : "True",
              c: ans.c === "False" || ans.c === false ? "False" : "True",
              d: ans.d === "False" || ans.d === false ? "False" : "True"
            },
            timestampSec: prevQ?.timestampSec || 0
          });
        });
        parsed.part3.forEach((item, idx) => {
          const num = Number(item.num) || idx + 1;
          const prevQ = updatedQuestions.find((q) => q.part === 3 && q.num === num);
          rebuilt.push({
            id: `P3_C${num}`,
            part: 3,
            num,
            topic: item.topic || prevQ?.topic || "Trả lời ngắn",
            answer: String(item.answer ?? ""),
            timestampSec: prevQ?.timestampSec || 0
          });
        });
        if (rebuilt.length > 0) {
          updatedQuestions = rebuilt;
        }
      }

      // 3. Nếu ô Mô tả mốc thời gian có nội dung -> tự động tách mốc thời gian & gán vào từng câu ngay cả khi chưa bấm nút tách trước đó
      let finalVideoDesc = editingExam.videoDesc || "";
      if (editVideoDesc.trim() !== "") {
        finalVideoDesc = editVideoDesc.trim();
        const localTs = parseTimestampsLocally(finalVideoDesc);
        const parsedTs = localTs.length > 0
          ? localTs
          : (appState.settings.geminiApiKey ? await parseTimestampsWithAI(appState.settings.geminiApiKey, finalVideoDesc) : []);
        updatedQuestions = applyParsedTimestampsToList(updatedQuestions, parsedTs);
      }

      let finalPdfDeUrl = editingExam.pdfDeDriveId || "";
      let finalPdfDapAnUrl = editingExam.pdfDapAnDriveId || "";
      let finalFolderUrl = editingExam.driveFolderUrl || "";
      let trashedCount = 0;
      let trashWarning = "";

      if (appState.settings.gasApiUrl) {
        const upRes = await updateExamFilesInGoogleDrive(
          appState.settings.gasApiUrl,
          {
            maDe: editingExam.maDe,
            tenDe: finalTenDe,
            chuyenDe: editingExam.chuyenDe || "Tổng hợp Ôn thi vào 10",
            thoiGian: finalThoiGian,
            videoId: finalVideoId,
            videoDesc: finalVideoDesc,
            answerMode: editingExam.answerMode || "auto",
            driveRootFolderId: appState.settings.driveRootFolderId,
            driveFolderUrl: editingExam.driveFolderUrl || "",
            oldPdfDeDriveId: editingExam.pdfDeDriveId || "",
            oldPdfDapAnDriveId: editingExam.pdfDapAnDriveId || "",
            pdfDeDriveId: finalPdfDeUrl,
            pdfDapAnDriveId: finalPdfDapAnUrl,
            questions: updatedQuestions
          },
          editFileDeObj,
          editFileDapAnObj
        );
        if (upRes.pdfDePreviewUrl) finalPdfDeUrl = upRes.pdfDePreviewUrl;
        if (upRes.pdfDapAnPreviewUrl) finalPdfDapAnUrl = upRes.pdfDapAnPreviewUrl;
        if (upRes.folderUrl) finalFolderUrl = upRes.folderUrl;
        trashedCount = Number(upRes.trashedCount) || 0;
        trashWarning = upRes.trashWarning || "";
      } else if (editFileDeObj || editFileDapAnObj) {
        throw new Error("Chưa cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API'!");
      }

      updateStateAndSync((prev) => ({
        ...prev,
        exams: prev.exams.map((item) =>
          item.maDe === editingExam.maDe
            ? {
                ...item,
                tenDe: finalTenDe,
                thoiGian: finalThoiGian,
                videoId: finalVideoId,
                videoDesc: finalVideoDesc,
                pdfDeDriveId: finalPdfDeUrl,
                pdfDapAnDriveId: finalPdfDapAnUrl,
                driveFolderUrl: finalFolderUrl,
                questions: updatedQuestions
              }
            : item
        )
      }));

      setEditingExam(null);
      if (trashWarning) {
        showToast("Đã cập nhật đề nhưng chưa chuyển được file cũ vào Thùng rác (" + trashWarning + "). Hãy chạy hàm capQuyenHeThong trong Apps Script!", "error");
      } else if ((editFileDeObj || editFileDapAnObj) && trashedCount === 0) {
        showToast("Đã lưu file mới nhưng Apps Script đang chạy bản cũ (chưa bật tự xóa file cũ). Hãy chọn 'Phiên bản mới' khi Triển khai lại Apps Script!", "error");
      } else if (trashedCount > 0) {
        showToast(`Đã cập nhật đề thi, đưa ${trashedCount} tệp cũ vào Thùng rác & đồng bộ Google Sheet!`);
      } else {
        showToast("Đã cập nhật đề thi & đồng bộ Google Sheet!");
      }
    } catch (err) {
      showToast(err.message || "Lỗi cập nhật đề thi!", "error");
    } finally {
      setIsUpdatingExam(false);
    }
  };

  const initQuestionsGrid = (c1 = countP1, c2 = countP2, c3 = countP3) => {
    const list = [];
    for (let i = 1; i <= c1; i++) {
      list.push({ id: `P1_C${i}`, part: 1, num: i, topic: "Đại số & Hình học", answer: "A", timestampSec: 0 });
    }
    for (let i = 1; i <= c2; i++) {
      list.push({
        id: `P2_C${i}`,
        part: 2,
        num: i,
        topic: "Vận dụng tổng hợp",
        answer: { a: "True", b: "True", c: "False", d: "False" },
        timestampSec: 0
      });
    }
    for (let i = 1; i <= c3; i++) {
      list.push({ id: `P3_C${i}`, part: 3, num: i, topic: "Trả lời ngắn", answer: "", timestampSec: 0 });
    }
    setQuestions(list);
    return list;
  };

  useEffect(() => {
    if (showCreator && questions.length === 0) {
      initQuestionsGrid();
    }
  }, [showCreator]);

  // 1. Dùng Gemini AI đọc bảng đáp án từ file đính kèm
  const handleExtractAnswersAI = async (silent = false) => {
    if (!fileDapAnObj) {
      if (!silent) showToast("Vui lòng chọn tệp Đáp án (.pdf, .png, .jpg, hoặc .docx) trước!", "error");
      return null;
    }
    setIsReadingAI(true);
    try {
      const parsed = await extractAnswersFromFileWithAI(
        appState.settings.geminiApiKey,
        fileDapAnObj,
        appState.settings.gasApiUrl
      );

      const newList = [];
      parsed.part1.forEach((item, idx) => {
        const num = Number(item.num) || idx + 1;
        newList.push({
          id: `P1_C${num}`,
          part: 1,
          num,
          topic: item.topic || "Trắc nghiệm",
          answer: ["A", "B", "C", "D"].includes(String(item.answer).toUpperCase()) ? String(item.answer).toUpperCase() : "A",
          timestampSec: 0
        });
      });

      parsed.part2.forEach((item, idx) => {
        const num = Number(item.num) || idx + 1;
        const ans = item.answer || {};
        newList.push({
          id: `P2_C${num}`,
          part: 2,
          num,
          topic: item.topic || "Đúng / Sai",
          answer: {
            a: ans.a === "False" || ans.a === false ? "False" : "True",
            b: ans.b === "False" || ans.b === false ? "False" : "True",
            c: ans.c === "False" || ans.c === false ? "False" : "True",
            d: ans.d === "False" || ans.d === false ? "False" : "True"
          },
          timestampSec: 0
        });
      });

      parsed.part3.forEach((item, idx) => {
        const num = Number(item.num) || idx + 1;
        newList.push({
          id: `P3_C${num}`,
          part: 3,
          num,
          topic: item.topic || "Trả lời ngắn",
          answer: String(item.answer ?? ""),
          timestampSec: 0
        });
      });

      if (newList.length === 0) {
        throw new Error("AI không tìm thấy bảng đáp án hợp lệ trong tệp này. Thầy có thể chuyển sang 'Điền đáp án thủ công'.");
      }

      setCountP1(parsed.part1.length);
      setCountP2(parsed.part2.length);
      setCountP3(parsed.part3.length);
      setQuestions(newList);
      setIsReadingAI(false);
      if (!silent) {
        showToast(`Gemini AI đã đọc xong ${newList.length} câu đáp án! Thầy kiểm tra lại bên dưới nhé.`);
      }
      return newList;
    } catch (err) {
      setIsReadingAI(false);
      showToast(err.message || "Lỗi đọc đáp án bằng Gemini AI", "error");
      return null;
    }
  };

  // 2. Tách Timestamp YouTube
  const handleAutoParseTimestamps = async () => {
    if (!videoDesc.trim()) {
      showToast("Vui lòng dán nội dung mô tả mốc thời gian YouTube trước!", "error");
      return;
    }
    setIsParsingAI(true);
    const baseQs = questions.length > 0 ? questions : initQuestionsGrid();
    const parsed = await parseTimestampsWithAI(appState.settings.geminiApiKey, videoDesc);
    setQuestions(
      baseQs.map((q) => {
        const found = parsed.find((p) => p.part === q.part && p.num === q.num);
        return found ? { ...q, timestampSec: found.timestampSec, topic: found.topic || q.topic } : q;
      })
    );
    setIsParsingAI(false);
    showToast(`Đã tự động gắn mốc thời gian & chuyên đề cho ${parsed.length} câu!`);
  };

  // 3. Lưu đề: Tự đọc AI nếu đang chọn chế độ tự động -> Upload lên Google Drive -> Ghi link & đáp án vào Google Sheet
  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!tenDe.trim()) {
      showToast("Vui lòng nhập tên đề thi!", "error");
      return;
    }

    let finalQuestions = questions.length > 0 ? questions : initQuestionsGrid();
    if (videoDesc.trim() !== "") {
      const localTs = parseTimestampsLocally(videoDesc.trim());
      if (localTs.length > 0) {
        finalQuestions = applyParsedTimestampsToList(finalQuestions, localTs);
      }
    }

    // Nếu giáo viên chọn "Tạo đáp án tự động" và có đính kèm file đáp án nhưng chưa bấm đọc trước
    if (answerMode === "auto" && fileDapAnObj) {
      const extracted = await handleExtractAnswersAI(true);
      if (extracted && extracted.length > 0) {
        finalQuestions = extracted;
      } else {
        return;
      }
    }

    const maDe = "DE" + Date.now();
    let finalPdfDeUrl = normalizeDrivePreviewUrl(pdfDeUrl);
    let finalPdfDapAnUrl = normalizeDrivePreviewUrl(pdfDapAnUrl) || finalPdfDeUrl;
    let folderDriveUrl = "";

    // Nếu người dùng chọn file từ máy tính để tải lên Google Drive + lưu Google Sheet
    if (fileDeObj || fileDapAnObj) {
      if (!appState.settings.gasApiUrl) {
        showToast("Thầy đang chọn tệp tải lên từ máy nhưng chưa nhập URL Google Apps Script trong mục 'Tổng quan & API'!", "error");
        return;
      }
      setIsUploadingDrive(true);
      try {
        const uploadRes = await uploadExamFilesToGoogleDrive(
          appState.settings.gasApiUrl,
          {
            maDe,
            tenDe: tenDe.trim(),
            chuyenDe,
            thoiGian: Number(thoiGian) || 90,
            videoId: extractYouTubeId(videoUrl),
            answerMode,
            driveRootFolderId: appState.settings.driveRootFolderId,
            questions: finalQuestions
          },
          fileDeObj,
          fileDapAnObj
        );
        if (uploadRes.pdfDePreviewUrl) finalPdfDeUrl = uploadRes.pdfDePreviewUrl;
        if (uploadRes.pdfDapAnPreviewUrl) finalPdfDapAnUrl = uploadRes.pdfDapAnPreviewUrl;
        folderDriveUrl = uploadRes.folderUrl || "";
        showToast("Đã tự động tạo thư mục trên Google Drive, lưu file & ghi link + đáp án vào Google Sheet!");
      } catch (err) {
        setIsUploadingDrive(false);
        showToast(err.message, "error");
        return;
      }
      setIsUploadingDrive(false);
    }

    const newExam = {
      maDe,
      tenDe: tenDe.trim(),
      chuyenDe,
      thoiGian: Number(thoiGian) || 90,
      ngayTao: new Date().toLocaleDateString("vi-VN"),
      trangThai: "Đã tạo xong",
      answerMode,
      videoId: extractYouTubeId(videoUrl),
      videoDesc,
      pdfDeDriveId: finalPdfDeUrl,
      pdfDapAnDriveId: finalPdfDapAnUrl,
      driveFolderUrl: folderDriveUrl,
      questions: finalQuestions
    };

    updateStateAndSync((prev) => ({
      ...prev,
      exams: [newExam, ...prev.exams]
    }));

    setShowCreator(false);
    setTenDe("");
    setFileDeObj(null);
    setFileDapAnObj(null);
    setPdfDeUrl("");
    setPdfDapAnUrl("");
    setVideoUrl("");
    setVideoDesc("");
    setQuestions([]);
    if (!fileDeObj && !fileDapAnObj) {
      showToast("Đã tạo đề thi mới thành công!");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Quản lý Đề thi (Tự động lưu Drive + Sheets & AI đọc đáp án)</h2>
          <p className="text-sm text-slate-500">Đưa file Đề & Đáp án từ web -> tự lưu vào Google Drive -> tự ghi link và đáp án vào Google Sheet.</p>
        </div>
        <button
          onClick={() => setShowCreator(!showCreator)}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl flex items-center gap-2 shadow-sm"
        >
          {showCreator ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showCreator ? "Đóng khung tạo đề" : "Tạo đề thi mới"}
        </button>
      </div>

      {showCreator && (
        <form onSubmit={handleSaveExam} className="bg-white rounded-2xl border-2 border-emerald-200 p-6 shadow-md space-y-6">
          <h3 className="text-lg font-bold text-emerald-800 border-b border-slate-100 pb-3">
            Thiết lập Đề thi mới (Tự động Google Drive + Google Sheets + Gemini AI)
          </h3>

          {/* Thông tin chung */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Tên đề thi *</label>
              <input
                type="text"
                required
                value={tenDe}
                onChange={(e) => setTenDe(e.target.value)}
                placeholder="VD: Đề số 2 - Thi thử vào lớp 10 Toán 9"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Thời gian làm bài (phút)</label>
              <input
                type="number"
                value={thoiGian}
                onChange={(e) => setThoiGian(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          {/* 1. Khu vực chọn File Đề & File Đáp án đẩy lên Google Drive */}
          <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-4">
            <div className="flex items-center gap-2 text-sky-900 font-bold text-sm">
              <CloudUpload className="w-5 h-5 text-sky-600" />
              <span>1. Tải File Đề & File Đáp án lên Google Drive (Tự động tạo thư mục, cấp quyền xem & lưu link vào Google Sheet)</span>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-white p-3.5 rounded-xl border border-sky-100 space-y-2">
                <label className="block text-sm font-bold text-slate-800">Tệp Đề thi (.PDF hoặc .DOCX)</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => setFileDeObj(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sky-100 file:text-sky-800 hover:file:bg-sky-200"
                />
                {fileDeObj && (
                  <p className="text-xs text-emerald-700 font-medium">Đã chọn: {fileDeObj.name} ({Math.round(fileDeObj.size / 1024)} KB)</p>
                )}
                <input
                  type="text"
                  value={pdfDeUrl}
                  onChange={(e) => setPdfDeUrl(e.target.value)}
                  placeholder="Hoặc dán sẵn Link Google Drive đề thi (nếu không upload file)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:border-sky-500 outline-none"
                />
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-sky-100 space-y-2">
                <label className="block text-sm font-bold text-slate-800">Tệp Bảng Đáp án (.PDF, Ảnh bảng đáp án .PNG/.JPG, hoặc .DOCX)</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,application/pdf,image/*"
                  onChange={(e) => setFileDapAnObj(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-100 file:text-emerald-800 hover:file:bg-emerald-200"
                />
                {fileDapAnObj && (
                  <p className="text-xs text-emerald-700 font-medium">Đã chọn: {fileDapAnObj.name} ({Math.round(fileDapAnObj.size / 1024)} KB)</p>
                )}
                <input
                  type="text"
                  value={pdfDapAnUrl}
                  onChange={(e) => setPdfDapAnUrl(e.target.value)}
                  placeholder="Hoặc dán sẵn Link Google Drive đáp án (nếu không upload file)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:border-sky-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Chọn chế độ Tạo đáp án tự động (Gemini AI) hay Điền thủ công */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-bold text-emerald-900">2. Phương thức tạo đáp án lưu vào Google Sheet:</span>
              <div className="flex rounded-xl bg-white p-1 border border-emerald-200 shadow-sm">
                <button
                  type="button"
                  onClick={() => setAnswerMode("auto")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    answerMode === "auto" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Bot className="w-4 h-4" /> Tạo đáp án tự động (Gemini AI)
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerMode("manual")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    answerMode === "manual" ? "bg-amber-600 text-white" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Hand className="w-4 h-4" /> Điền đáp án thủ công
                </button>
              </div>
            </div>

            {answerMode === "auto" ? (
              <div className="bg-white p-4 rounded-xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">
                    Chế độ Tự động: Gemini AI sẽ đọc trực tiếp bảng đáp án từ tệp Đáp án bạn vừa chọn ở trên!
                  </p>
                  <p>
                    Hỗ trợ nhận diện đầy đủ Phần I (A/B/C/D), Phần II (Đúng/Sai a, b, c, d), Phần III (Trả lời ngắn) và tự lưu vào tab <code className="text-emerald-700 font-semibold">DapAnChuan</code> trên Google Sheet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExtractAnswersAI(false)}
                  disabled={isReadingAI}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-2 shrink-0 shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  {isReadingAI ? "Gemini AI đang đọc bảng đáp án..." : "Đọc đáp án bằng Gemini AI ngay"}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white p-3.5 rounded-xl border border-amber-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Số câu Phần I (A/B/C/D)</label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    value={countP1}
                    onChange={(e) => setCountP1(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Số câu Phần II (Đúng/Sai)</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={countP2}
                    onChange={(e) => setCountP2(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Số câu Phần III (Trả lời ngắn)</label>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    value={countP3}
                    onChange={(e) => setCountP3(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => initQuestionsGrid(countP1, countP2, countP3)}
                    className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg"
                  >
                    Tạo khung nhập tay
                  </button>
                </div>
              </div>
            )}

            {/* Lưới hiển thị & chỉnh sửa đáp án (dùng cho cả kiểm tra kết quả AI đọc lẫn điền thủ công) */}
            {questions.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 max-h-80 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Bảng đáp án chuẩn sẽ lưu vào Google Sheet ({questions.length} câu) — Có thể chỉnh sửa trực tiếp:
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {questions.map((q, idx) => (
                    <div key={q.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>Phần {q.part} - Câu {q.num}</span>
                        <span className="text-emerald-700">Mốc: {formatSeconds(q.timestampSec)}</span>
                      </div>
                      <input
                        type="text"
                        value={q.topic}
                        onChange={(e) => {
                          const copy = [...questions];
                          copy[idx] = { ...q, topic: e.target.value };
                          setQuestions(copy);
                        }}
                        placeholder="Chuyên đề câu hỏi"
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-xs"
                      />
                      {q.part === 1 && (
                        <div className="flex gap-1">
                          {["A", "B", "C", "D"].map((opt) => (
                            <button
                              type="button"
                              key={opt}
                              onClick={() => {
                                const copy = [...questions];
                                copy[idx] = { ...q, answer: opt };
                                setQuestions(copy);
                              }}
                              className={`flex-1 py-1 rounded font-bold ${
                                q.answer === opt ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-600"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                      {q.part === 2 && (
                        <div className="grid grid-cols-4 gap-1">
                          {["a", "b", "c", "d"].map((sub) => (
                            <button
                              type="button"
                              key={sub}
                              onClick={() => {
                                const copy = [...questions];
                                copy[idx] = {
                                  ...q,
                                  answer: { ...q.answer, [sub]: q.answer[sub] === "True" ? "False" : "True" }
                                };
                                setQuestions(copy);
                              }}
                              className={`py-1 rounded font-bold ${
                                q.answer[sub] === "True" ? "bg-teal-600 text-white" : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {sub}:{q.answer[sub] === "True" ? "Đ" : "S"}
                            </button>
                          ))}
                        </div>
                      )}
                      {q.part === 3 && (
                        <input
                          type="text"
                          value={q.answer}
                          onChange={(e) => {
                            const copy = [...questions];
                            copy[idx] = { ...q, answer: e.target.value };
                            setQuestions(copy);
                          }}
                          placeholder="Đáp án số (VD: 4.5)"
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-bold text-emerald-700"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Video YouTube chữa đề (Tùy chọn) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Video className="w-4 h-4 text-rose-600" /> 3. Gắn Video YouTube & Tách mốc thời gian từng câu (Tùy chọn)
              </span>
              <button
                type="button"
                onClick={handleAutoParseTimestamps}
                disabled={isParsingAI}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isParsingAI ? "Đang tách mốc thời gian..." : "Tự tách Timestamp câu hỏi"}
              </button>
            </div>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Link Video YouTube chữa đề (VD: https://www.youtube.com/watch?v=7JJ20IGIdhI)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            />
            <textarea
              rows={3}
              value={videoDesc}
              onChange={(e) => setVideoDesc(e.target.value)}
              placeholder="Dán mô tả mốc thời gian từ YouTube (VD: 1:48 Phần I: Câu 1 (Hình học)...)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isUploadingDrive || isReadingAI}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold flex items-center gap-2 shadow"
            >
              <CloudUpload className="w-4 h-4" />
              {isUploadingDrive
                ? "Đang tải lên Google Drive & Ghi Google Sheet..."
                : "Lưu & Tải lên Google Drive + Google Sheet"}
            </button>
          </div>
        </form>
      )}

      {/* Danh sách đề thi hiện có */}
      <div className="grid md:grid-cols-2 gap-4">
        {appState.exams.map((exam) => (
          <div key={exam.maDe} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">{exam.maDe}</span>
                  {exam.answerMode && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium">
                      {exam.answerMode === "auto" ? "AI Đáp án" : "Thủ công"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditExamModal(exam)}
                    className="px-2.5 py-1 rounded-lg border border-blue-500 text-blue-600 hover:bg-blue-50 text-xs font-semibold flex items-center gap-1 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Xóa đề "${exam.tenDe}"?`)) {
                        updateStateAndSync((prev) => ({
                          ...prev,
                          exams: prev.exams.filter((x) => x.maDe !== exam.maDe)
                        }));
                        showToast("Đã xóa đề thi!");
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                </div>
              </div>
              <h3 className="font-bold text-slate-900">{exam.tenDe}</h3>
              <p className="text-xs text-slate-500 mt-1">
                {exam.questions.length} câu hỏi • {exam.thoiGian} phút • Ngày tạo: {exam.ngayTao}
              </p>
              {exam.driveFolderUrl && (
                <a
                  href={exam.driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline mt-2 font-medium"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Mở thư mục trên Google Drive
                </a>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              {exam.pdfDeDriveId && (
                <a
                  href={normalizeDrivePreviewUrl(exam.pdfDeDriveId)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-xs font-semibold flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> Xem PDF Đề
                </a>
              )}
              {exam.pdfDapAnDriveId && exam.pdfDapAnDriveId !== exam.pdfDeDriveId && (
                <a
                  href={normalizeDrivePreviewUrl(exam.pdfDapAnDriveId)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Xem PDF Đáp án
                </a>
              )}
              {exam.videoId && (
                <button
                  type="button"
                  onClick={() => openVideoAt(exam.tenDe, exam.videoId, 0)}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" /> Xem Video chữa
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Modal Cập nhật Đề thi */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-6">
            <div className="bg-blue-600 px-5 py-3.5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2 font-bold text-base">
                <Edit3 className="w-4 h-4" />
                <span>Cập nhật Đề thi ({editingExam.maDe})</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateExam} className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
                <strong>Quy tắc cập nhật:</strong> Ô nào bạn sửa hoặc tải tệp mới sẽ <strong>ghi đè và xóa tệp gốc</strong> trên Drive; ô nào để trống sẽ <strong>giữ nguyên như bản gốc</strong>.
              </div>

              <div className="grid md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-800 mb-1">Tên đề mới (Bỏ trống nếu giữ nguyên)</label>
                  <input
                    type="text"
                    value={editTenDe}
                    onChange={(e) => setEditTenDe(e.target.value)}
                    placeholder={editingExam.tenDe || "Nhập tên đề mới..."}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1">Thời gian (phút)</label>
                  <input
                    type="number"
                    value={editThoiGian}
                    onChange={(e) => setEditThoiGian(e.target.value)}
                    placeholder={String(editingExam.thoiGian || 90)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">Link Video chữa bài YouTube (Bỏ trống nếu giữ nguyên)</label>
                <input
                  type="text"
                  value={editVideoUrl}
                  onChange={(e) => setEditVideoUrl(e.target.value)}
                  placeholder="https://youtu.be/... hoặc https://www.youtube.com/watch?v=..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-bold text-slate-800">Mô tả mốc thời gian (Tùy chọn)</label>
                  <button
                    type="button"
                    onClick={handleEditAutoParseTimestamps}
                    disabled={isEditParsingAI}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    {isEditParsingAI ? "Đang tách mốc..." : "Tự tách Timestamp câu hỏi"}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={editVideoDesc}
                  onChange={(e) => setEditVideoDesc(e.target.value)}
                  placeholder="Dán mô tả mốc thời gian từ YouTube (VD: 1:48 Phần I: Câu 1...)"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-slate-800">
                  Tải lại File Đề / Đáp án (Bỏ trống nếu giữ nguyên)
                </label>

                <div className="flex flex-wrap items-center border border-slate-300 rounded-lg overflow-hidden text-sm">
                  <span className="px-3 py-2 bg-slate-100 text-slate-700 font-medium border-r border-slate-300 min-w-[140px]">
                    Đề bài (.docx/.pdf)
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => setEditFileDeObj(e.target.files?.[0] || null)}
                    className="flex-1 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
                {editFileDeObj && (
                  <p className="text-xs text-emerald-700 font-medium">
                    File đề mới: {editFileDeObj.name} ({Math.round(editFileDeObj.size / 1024)} KB)
                  </p>
                )}

                <div className="flex flex-wrap items-center border border-slate-300 rounded-lg overflow-hidden text-sm">
                  <span className="px-3 py-2 bg-slate-100 text-slate-700 font-medium border-r border-slate-300 min-w-[140px]">
                    Đáp án (.docx/.pdf)
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,application/pdf,image/*"
                    onChange={(e) => setEditFileDapAnObj(e.target.files?.[0] || null)}
                    className="flex-1 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
                {editFileDapAnObj && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-emerald-700 font-medium">
                      File đáp án mới: {editFileDapAnObj.name} ({Math.round(editFileDapAnObj.size / 1024)} KB)
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editReReadAI}
                        onChange={(e) => setEditReReadAI(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Tự động dùng Gemini AI đọc lại bảng đáp án từ tệp mới này</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Tùy chọn sửa nhanh đáp án từng câu trực tiếp */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowEditAnswers(!showEditAnswers)}
                  className="w-full flex items-center justify-between text-xs font-bold text-slate-800"
                >
                  <span>Chỉnh sửa trực tiếp đáp án chuẩn ({editQuestions.length} câu) — Bấm để mở/thu gọn</span>
                  <span className="text-blue-600">{showEditAnswers ? "Thu gọn ▲" : "Mở bảng đáp án ▼"}</span>
                </button>
                {showEditAnswers && (
                  <div className="grid sm:grid-cols-2 gap-2 mt-3 max-h-56 overflow-y-auto pr-1">
                    {editQuestions.map((q, idx) => (
                      <div key={q.id} className="p-2 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-slate-800">
                          <span>Phần {q.part} - Câu {q.num}</span>
                          <span className="text-emerald-700">Mốc: {formatSeconds(q.timestampSec)}</span>
                        </div>
                        {q.part === 1 && (
                          <div className="flex gap-1">
                            {["A", "B", "C", "D"].map((opt) => (
                              <button
                                type="button"
                                key={opt}
                                onClick={() => {
                                  const copy = [...editQuestions];
                                  copy[idx] = { ...q, answer: opt };
                                  setEditQuestions(copy);
                                }}
                                className={`flex-1 py-0.5 rounded font-bold ${
                                  q.answer === opt ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}
                        {q.part === 2 && (
                          <div className="grid grid-cols-4 gap-1">
                            {["a", "b", "c", "d"].map((sub) => (
                              <button
                                type="button"
                                key={sub}
                                onClick={() => {
                                  const copy = [...editQuestions];
                                  copy[idx] = {
                                    ...q,
                                    answer: { ...q.answer, [sub]: q.answer[sub] === "True" ? "False" : "True" }
                                  };
                                  setEditQuestions(copy);
                                }}
                                className={`py-0.5 rounded font-bold ${
                                  q.answer[sub] === "True" ? "bg-teal-600 text-white" : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {sub}:{q.answer[sub] === "True" ? "Đ" : "S"}
                              </button>
                            ))}
                          </div>
                        )}
                        {q.part === 3 && (
                          <input
                            type="text"
                            value={q.answer}
                            onChange={(e) => {
                              const copy = [...editQuestions];
                              copy[idx] = { ...q, answer: e.target.value };
                              setEditQuestions(copy);
                            }}
                            className="w-full px-2 py-0.5 rounded border border-slate-200 font-bold text-emerald-700"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  disabled={isUpdatingExam}
                  className="px-4 py-2 rounded-lg bg-slate-500 hover:bg-slate-600 text-white text-sm font-semibold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingExam}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Save className="w-4 h-4" />
                  {isUpdatingExam ? "Đang lưu & cập nhật Drive..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminLessonsTab({ appState, updateStateAndSync, showToast, openVideoAt }) {
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [driveLink, setDriveLink] = useState("");

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newItem = {
      id: "BH" + Date.now(),
      title: title.trim(),
      videoUrl: videoUrl.trim(),
      driveLink: normalizeDrivePreviewUrl(driveLink),
      hasFile: Boolean(driveLink.trim()),
      createdAt: new Date().toLocaleDateString("vi-VN")
    };
    updateStateAndSync((prev) => ({ ...prev, lessons: [newItem, ...prev.lessons] }));
    setTitle("");
    setVideoUrl("");
    setDriveLink("");
    showToast("Đã thêm bài học mới!");
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm grid md:grid-cols-4 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-700 mb-1">Tên bài học mới *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Bài 6: Hệ thức lượng trong tam giác vuông"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Link YouTube bài giảng</label>
          <input
            type="text"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://youtube.com/..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Link PDF phiếu bài tập (Drive)</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={driveLink}
              onChange={(e) => setDriveLink(e.target.value)}
              placeholder="Link Drive..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button type="submit" className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl text-sm shrink-0">
              Thêm
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="p-3.5">Tên bài học</th>
              <th className="p-3.5">Video bài giảng</th>
              <th className="p-3.5">Tài liệu PDF</th>
              <th className="p-3.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {appState.lessons.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="p-3.5 font-semibold text-slate-900">{item.title}</td>
                <td className="p-3.5">
                  {item.videoUrl ? (
                    <button
                      onClick={() => openVideoAt(item.title, item.videoUrl, 0)}
                      className="text-rose-600 font-semibold text-xs flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" /> Xem Video
                    </button>
                  ) : (
                    <span className="text-slate-400 text-xs">Chưa có</span>
                  )}
                </td>
                <td className="p-3.5">
                  {item.driveLink ? (
                    <a href={item.driveLink} target="_blank" rel="noreferrer" className="text-sky-600 font-semibold text-xs">
                      Mở PDF Drive
                    </a>
                  ) : (
                    <span className="text-slate-400 text-xs">Không có file</span>
                  )}
                </td>
                <td className="p-3.5 text-right">
                  <button
                    onClick={() => {
                      updateStateAndSync((prev) => ({
                        ...prev,
                        lessons: prev.lessons.filter((x) => x.id !== item.id)
                      }));
                      showToast("Đã xóa bài học!");
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminTopicsTab({ appState, updateStateAndSync, showToast, openVideoAt }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [driveLink, setDriveLink] = useState("");

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newItem = {
      maCD: "CD" + Date.now(),
      title: title.trim(),
      description: description.trim(),
      videoUrl: videoUrl.trim(),
      driveLink: normalizeDrivePreviewUrl(driveLink),
      hasFile: Boolean(driveLink.trim())
    };
    updateStateAndSync((prev) => ({ ...prev, topics: [newItem, ...prev.topics] }));
    setTitle("");
    setDescription("");
    setVideoUrl("");
    setDriveLink("");
    showToast("Đã thêm chuyên đề mới!");
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên chuyên đề *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Chuyên đề Rút gọn biểu thức chứa căn"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Link Video YouTube</label>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Link tài liệu PDF Drive</label>
            <input
              type="text"
              value={driveLink}
              onChange={(e) => setDriveLink(e.target.value)}
              placeholder="Link Drive..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
        <div className="flex gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả ngắn nội dung trọng tâm của chuyên đề..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <button type="submit" className="px-5 py-2 bg-emerald-600 text-white font-bold rounded-xl text-sm">
            Thêm chuyên đề
          </button>
        </div>
      </form>

      <div className="grid md:grid-cols-2 gap-4">
        {appState.topics.map((t) => (
          <div key={t.maCD} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-slate-900">{t.title}</h3>
                <button
                  onClick={() => {
                    updateStateAndSync((prev) => ({
                      ...prev,
                      topics: prev.topics.filter((x) => x.maCD !== t.maCD)
                    }));
                    showToast("Đã xóa chuyên đề!");
                  }}
                  className="text-slate-400 hover:text-rose-600 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1">{t.description}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
              {t.videoUrl && (
                <button
                  onClick={() => openVideoAt(t.title, t.videoUrl, 0)}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" /> Video giảng
                </button>
              )}
              {t.driveLink && (
                <a href={t.driveLink} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 text-xs font-semibold">
                  Xem PDF tài liệu
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminStudentsTab({ appState, setAppState, updateStateAndSync, showToast }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);

  // Modal Thêm / Cập nhật Học Sinh
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formUsername, setFormUsername] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formFullName, setFormFullName] = useState("");
  const [formClass, setFormClass] = useState("9A4");
  const [formSchool, setFormSchool] = useState(appState.settings.schoolName || "THCS Chấn Hưng");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    let pass = "";
    for (let i = 0; i < 6; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pass;
  };

  const openAddModal = () => {
    setEditingStudent(null);
    const nextNum = appState.users.filter((u) => u.role === "STUDENT").length + 1;
    setFormUsername(`hocsinh${String(nextNum).padStart(2, "0")}`);
    setFormPassword(generateRandomPassword());
    setFormFullName("");
    setFormClass("9A4");
    setFormSchool(appState.settings.schoolName || "THCS Chấn Hưng");
    setFormPhone("");
    setFormEmail("");
    setModalOpen(true);
  };

  const openEditModal = (stu) => {
    setEditingStudent(stu);
    setFormUsername(stu.username || "");
    setFormPassword(stu.password || "");
    setFormFullName(stu.fullName || "");
    setFormClass(stu.studentClass || "9A4");
    setFormSchool(stu.school || appState.settings.schoolName || "THCS Chấn Hưng");
    setFormPhone(stu.phone || "");
    setFormEmail(stu.email || "");
    setModalOpen(true);
  };

  const handleSaveStudent = (e) => {
    e.preventDefault();
    const cleanUser = formUsername.trim();
    const cleanPass = formPassword.trim();
    const cleanName = formFullName.trim();

    if (!cleanUser || !cleanPass || !cleanName) {
      showToast("Vui lòng nhập đầy đủ User (*), Pass (*) và Họ tên (*)!", "error");
      return;
    }

    const isDuplicate = appState.users.some(
      (u) =>
        u.username.trim().toLowerCase() === cleanUser.toLowerCase() &&
        (!editingStudent || u.id !== editingStudent.id)
    );
    if (isDuplicate) {
      showToast(`Tên đăng nhập "${cleanUser}" đã tồn tại!`, "error");
      return;
    }

    if (editingStudent) {
      updateStateAndSync((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === editingStudent.id
            ? {
                ...u,
                username: cleanUser,
                password: cleanPass,
                fullName: cleanName,
                studentClass: formClass.trim() || "9A4",
                school: formSchool.trim() || prev.settings.schoolName || "THCS Chấn Hưng",
                phone: formPhone.trim(),
                email: formEmail.trim()
              }
            : u
        )
      }));
      showToast(`Đã cập nhật tài khoản "${cleanUser}" và lưu vào Google Sheets!`);
    } else {
      const newStu = {
        id: "STU_" + Date.now(),
        username: cleanUser,
        password: cleanPass,
        role: "STUDENT",
        fullName: cleanName,
        studentClass: formClass.trim() || "9A4",
        school: formSchool.trim() || appState.settings.schoolName || "THCS Chấn Hưng",
        email: formEmail.trim(),
        phone: formPhone.trim(),
        status: "Hoạt động",
        createdAt: new Date().toLocaleString("vi-VN"),
        lastLoginAt: "Chưa đăng nhập",
        totalTimeMinutes: 0,
        exercisesCompleted: 0,
        examsCompleted: 0
      };
      updateStateAndSync((prev) => ({ ...prev, users: [...prev.users, newStu] }));
      showToast(`Đã thêm học sinh ${newStu.fullName} (Pass: ${newStu.password}) và lưu vào Google Sheets!`);
    }

    setModalOpen(false);
    setEditingStudent(null);
  };

  const handleToggleLock = (stu) => {
    const nextStatus = stu.status === "Hoạt động" ? "Tạm khóa" : "Hoạt động";
    updateStateAndSync((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === stu.id ? { ...u, status: nextStatus } : u))
    }));
    showToast(`Đã chuyển tài khoản "${stu.username}" sang trạng thái ${nextStatus} và đồng bộ Google Sheets!`);
  };

  const handleDeleteStudent = (stu) => {
    if (!window.confirm(`Thầy có chắc chắn muốn xóa tài khoản "${stu.username}" (${stu.fullName}) không?`)) {
      return;
    }
    updateStateAndSync((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== stu.id)
    }));
    showToast(`Đã xóa tài khoản "${stu.username}" và cập nhật lên Google Sheets!`);
  };

  const handleSyncUsersFromSheet = async () => {
    if (!appState.settings.gasApiUrl) {
      showToast("Chưa cấu hình URL Google Apps Script Web App trong mục Tổng quan & API!", "error");
      return;
    }
    setIsSyncingSheet(true);
    const res = await syncWithGoogleSheets(appState.settings.gasApiUrl, "GET_STATE");
    setIsSyncingSheet(false);
    if (res && res.success && res.data && Array.isArray(res.data.users)) {
      setAppState((prev) => ({
        ...prev,
        users: res.data.users
      }));
      showToast("Đã đồng bộ danh sách tài khoản từ tab TaiKhoanHocSinh trên Google Sheets!");
    } else {
      showToast("Không tải được dữ liệu từ Google Sheets. Hãy kiểm tra lại URL Apps Script!", "error");
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return appState.users
      .filter((u) => u.role === "STUDENT")
      .filter(
        (u) =>
          !q ||
          (u.username || "").toLowerCase().includes(q) ||
          (u.fullName || "").toLowerCase().includes(q) ||
          (u.studentClass || "").toLowerCase().includes(q)
      );
  }, [appState.users, searchTerm]);

  return (
    <div className="space-y-4">
      {/* Thanh tiêu đề & nút Thêm Học sinh giống mẫu */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Quản lý Học sinh</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tự động lưu và đồng bộ hai chiều với tab <span className="font-semibold text-emerald-700">TaiKhoanHocSinh</span> trong Google Sheets
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm user, họ tên, lớp..."
              className="pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm w-52 focus:outline-none focus:border-blue-500"
            />
          </div>
          {appState.settings.gasApiUrl && (
            <button
              type="button"
              onClick={handleSyncUsersFromSheet}
              disabled={isSyncingSheet}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold rounded-lg text-sm flex items-center gap-1.5 shadow-sm"
            >
              <RefreshCw className={`w-4 h-4 text-emerald-600 ${isSyncingSheet ? "animate-spin" : ""}`} />
              {isSyncingSheet ? "Đang đồng bộ..." : "Tải từ Sheets"}
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Thêm Học sinh
          </button>
        </div>
      </div>

      {/* Bảng danh sách tài khoản học sinh */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-800 font-bold">
            <tr>
              <th className="py-3.5 px-4">Username</th>
              <th className="py-3.5 px-4">Họ Tên</th>
              <th className="py-3.5 px-4">Lớp - Trường</th>
              <th className="py-3.5 px-4">Mật khẩu</th>
              <th className="py-3.5 px-4">Trạng thái</th>
              <th className="py-3.5 px-4">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredStudents.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  Chưa có tài khoản học sinh nào phù hợp. Bấm <span className="font-semibold text-blue-600">+ Thêm Học sinh</span> để tạo mới.
                </td>
              </tr>
            ) : (
              filteredStudents.map((stu) => (
                <tr key={stu.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{stu.username}</td>
                  <td className="py-3.5 px-4 text-slate-800">{stu.fullName}</td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {stu.studentClass || "9A4"} - {stu.school || appState.settings.schoolName || "THCS Chấn Hưng"}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-800">{stu.password}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded text-xs font-bold text-white ${
                        stu.status === "Hoạt động" ? "bg-emerald-600" : "bg-slate-500"
                      }`}
                    >
                      {stu.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(stu)}
                        className="px-2.5 py-1 rounded border border-blue-500 text-blue-600 hover:bg-blue-50 text-xs font-semibold transition"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleLock(stu)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                          stu.status === "Hoạt động"
                            ? "bg-amber-400 hover:bg-amber-500 text-slate-900"
                            : "bg-emerald-500 hover:bg-emerald-600 text-white"
                        }`}
                      >
                        {stu.status === "Hoạt động" ? "Khóa" : "Mở khóa"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStudent(stu)}
                        className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Thêm / Cập nhật Học Sinh */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingStudent ? "Cập nhật Học Sinh" : "Thêm Học Sinh"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">User (*)</label>
                  <input
                    type="text"
                    required
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="VD: hocsinh01"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-slate-800">Pass (*)</label>
                    <button
                      type="button"
                      onClick={() => setFormPassword(generateRandomPassword())}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Tạo ngẫu nhiên
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Họ tên (*)</label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="VD: Nguyễn Văn B"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Lớp</label>
                  <input
                    type="text"
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value)}
                    placeholder="VD: 9A4"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Trường</label>
                  <input
                    type="text"
                    value={formSchool}
                    onChange={(e) => setFormSchool(e.target.value)}
                    placeholder="VD: THCS Chấn Hưng"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">SĐT</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="Số điện thoại"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Email</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="Email (nếu có)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-sm shadow-sm transition mt-2"
              >
                Lưu
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminResultsTab({ appState }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
        <h3 className="font-bold text-slate-900">Bảng tổng hợp kết quả thi của học sinh</h3>
        <span className="text-xs text-slate-500">Tổng số lượt nộp bài: {appState.results.length}</span>
      </div>
      <table className="w-full text-sm text-left">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
          <tr>
            <th className="p-3.5">Học sinh</th>
            <th className="p-3.5">Đề thi</th>
            <th className="p-3.5">Phần I / II / III</th>
            <th className="p-3.5">Tổng điểm</th>
            <th className="p-3.5">Thời gian nộp</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {appState.results.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="p-3.5 font-semibold text-slate-900">{r.studentName}</td>
              <td className="p-3.5 text-slate-700">{r.tenDe}</td>
              <td className="p-3.5 text-xs text-slate-600">
                {r.scoreP1}đ / {r.scoreP2}đ / {r.scoreP3}đ
              </td>
              <td className="p-3.5">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-extrabold">
                  {r.totalScore} điểm
                </span>
              </td>
              <td className="p-3.5 text-xs text-slate-500">{r.submittedAt}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =========================================================================
// KHÔNG GIAN LÀM BÀI & XEM KẾT QUẢ CỦA HỌC SINH
// =========================================================================

function StudentExamWorkspace({
  exam,
  studentAnswers,
  setStudentAnswers,
  timeLeftSec,
  submittedResult,
  isGradingAI,
  onSubmit,
  onExit,
  openVideoAt
}) {
  const [mobilePane, setMobilePane] = useState("pdf");
  const pdfUrl = submittedResult
    ? normalizeDrivePreviewUrl(exam.pdfDapAnDriveId || exam.pdfDeDriveId)
    : normalizeDrivePreviewUrl(exam.pdfDeDriveId);

  const resolvedVideoId = extractYouTubeId(exam.videoId || exam.videoUrl || "");
  const part1Qs = exam.questions.filter((q) => q.part === 1);
  const part2Qs = exam.questions.filter((q) => q.part === 2);
  const part3Qs = exam.questions.filter((q) => q.part === 3);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-900 text-base">{exam.tenDe}</h2>
          <p className="text-xs text-slate-500">
            {submittedResult ? "Chế độ xem lại bài làm & đáp án chi tiết" : "Đang làm bài thi trực tuyến"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!submittedResult ? (
            <>
              <div className={`px-4 py-2 rounded-xl font-mono font-bold text-base flex items-center gap-2 ${timeLeftSec < 300 ? "bg-rose-100 text-rose-700 animate-pulse" : "bg-amber-50 text-amber-800 border border-amber-200"}`}>
                <Clock className="w-4 h-4" />
                {formatSeconds(timeLeftSec)}
              </div>
              <button
                onClick={onSubmit}
                disabled={isGradingAI}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isGradingAI ? "Đang chấm..." : "Nộp bài"}
              </button>
            </>
          ) : (
            <button
              onClick={onExit}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-sm"
            >
              Quay về danh sách đề
            </button>
          )}
        </div>
      </div>

      <div className="flex lg:hidden rounded-xl bg-slate-200 p-1">
        <button
          onClick={() => setMobilePane("pdf")}
          className={`flex-1 py-2 rounded-lg text-xs font-bold ${mobilePane === "pdf" ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}
        >
          Xem Đề / Đáp án PDF
        </button>
        <button
          onClick={() => setMobilePane("sheet")}
          className={`flex-1 py-2 rounded-lg text-xs font-bold ${mobilePane === "sheet" ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}
        >
          {submittedResult ? "Kết quả & Video chữa" : "Phiếu trả lời"}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className={`lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm ${mobilePane === "pdf" ? "block" : "hidden lg:block"}`}>
          <div className="bg-slate-800 text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
            <span>{submittedResult ? "Tài liệu Đáp án & Hướng dẫn giải (PDF)" : "Đề thi chính thức (PDF)"}</span>
            {pdfUrl && (
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-emerald-300 hover:underline">
                Mở tab mới ↗
              </a>
            )}
          </div>
          {pdfUrl ? (
            <iframe src={pdfUrl} title="PDF Viewer" className="w-full h-[74vh] border-0" />
          ) : (
            <div className="h-[60vh] flex items-center justify-center text-slate-400 text-sm p-6 text-center">
              Đề thi này chưa gắn liên kết file PDF Drive. Giáo viên có thể cập nhật trong mục Quản lý Đề thi.
            </div>
          )}
        </div>

        <div className={`lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm max-h-[80vh] overflow-y-auto space-y-6 ${mobilePane === "sheet" ? "block" : "hidden lg:block"}`}>
          {submittedResult ? (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white text-center shadow">
                <p className="text-xs uppercase tracking-wider text-emerald-100 font-semibold">Tổng điểm bài thi</p>
                <p className="text-4xl font-extrabold my-1">{submittedResult.totalScore} / 10</p>
                <div className="flex justify-center gap-3 text-xs text-emerald-100 mt-2">
                  <span>Phần I: {submittedResult.scoreP1}đ</span>
                  <span>•</span>
                  <span>Phần II: {submittedResult.scoreP2}đ</span>
                  <span>•</span>
                  <span>Phần III: {submittedResult.scoreP3}đ</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Nhận xét & Lộ trình ôn tập từ Giáo viên AI</span>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{submittedResult.aiFeedback}</p>
              </div>

              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-900 text-sm">Chi tiết từng câu & Video chữa bài:</h4>
                {submittedResult.questionDetails.map((item) => {
                  const isPartialPart2 = item.part === 2 && item.earned > 0 && !item.isCorrect;
                  const cardTone = item.isCorrect
                    ? "bg-emerald-50/70 border-emerald-300"
                    : isPartialPart2
                    ? "bg-amber-50/60 border-amber-300"
                    : "bg-rose-50/60 border-rose-200";
                  const scoreTone = item.earned > 0 ? "text-emerald-700" : "text-rose-700";
                  const statusLabel = item.isCorrect
                    ? `+${item.earned}đ • Đúng hoàn toàn`
                    : isPartialPart2
                    ? `+${item.earned}đ • Đúng ${item.subRightCount}/4 ý`
                    : `0đ • Sai / Chưa trả lời`;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${cardTone}`}
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <p className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span>Phần {item.part} - Câu {item.num}</span>
                          <span className={`px-2 py-0.5 rounded-md bg-white/80 border border-current/15 ${scoreTone}`}>
                            {statusLabel}
                          </span>
                        </p>

                        {item.part === 2 && typeof item.answer === "object" ? (
                          <div className="space-y-1.5 pt-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-600 font-medium">HS đã chọn:</span>
                              {["a", "b", "c", "d"].map((k) => {
                                const uVal = item.userAnswer ? item.userAnswer[k] : null;
                                const kVal = item.answer[k];
                                const uText = uVal === "True" ? "Đ" : uVal === "False" ? "S" : "Trống";
                                const isSubRight = uVal !== null && uVal !== undefined && uVal === kVal;
                                return (
                                  <span
                                    key={k}
                                    className={`px-2 py-0.5 rounded-md font-bold border ${
                                      isSubRight
                                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                        : "bg-rose-100 text-rose-800 border-rose-300"
                                    }`}
                                  >
                                    {k}:{uText} {isSubRight ? "✓" : "✗"}
                                  </span>
                                );
                              })}
                            </div>
                            <p className="text-slate-600">
                              Đáp án đúng:{" "}
                              <span className="font-bold text-slate-900">
                                {["a", "b", "c", "d"]
                                  .map((k) => `${k}:${item.answer[k] === "True" ? "Đ" : "S"}`)
                                  .join(", ")}
                              </span>
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700">
                            <span>
                              HS đã chọn:{" "}
                              <span
                                className={`inline-block px-2 py-0.5 rounded-md font-bold border ${
                                  item.isCorrect
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                    : "bg-rose-100 text-rose-800 border-rose-300"
                                }`}
                              >
                                {item.userAnswer !== null && String(item.userAnswer).trim() !== ""
                                  ? `${item.userAnswer} ${item.isCorrect ? "✓" : "✗"}`
                                  : "Chưa trả lời ✗"}
                              </span>
                            </span>
                            <span>
                              Đáp án đúng: <span className="font-bold text-slate-900">{item.answer}</span>
                            </span>
                          </div>
                        )}
                      </div>

                      {resolvedVideoId && (
                        <button
                          type="button"
                          onClick={() =>
                            openVideoAt(`Chữa Phần ${item.part} - Câu ${item.num} (${item.topic})`, resolvedVideoId, item.timestampSec)
                          }
                          className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1 shrink-0 shadow-sm self-start sm:self-center"
                        >
                          <Play className="w-3 h-3" /> Video ({formatSeconds(item.timestampSec)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {part1Qs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl">
                    Phần I. Trắc nghiệm nhiều phương án lựa chọn (0,25đ / câu)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {part1Qs.map((q) => (
                      <div key={q.id} className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">Câu {q.num}</span>
                        <div className="flex gap-1">
                          {["A", "B", "C", "D"].map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setStudentAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              className={`w-7 h-7 rounded-lg text-xs font-bold transition ${
                                studentAnswers[q.id] === opt
                                  ? "bg-teal-600 text-white shadow-sm"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {part2Qs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-sky-800 bg-sky-50 px-3 py-2 rounded-xl">
                    Phần II. Trắc nghiệm Đúng / Sai (Tối đa 1,0đ / câu)
                  </h3>
                  <div className="space-y-2.5">
                    {part2Qs.map((q) => {
                      const cur = studentAnswers[q.id] || {};
                      return (
                        <div key={q.id} className="p-3 rounded-xl border border-slate-200 space-y-2">
                          <p className="text-xs font-bold text-slate-800">Câu {q.num}</p>
                          <div className="grid grid-cols-2 gap-2">
                            {["a", "b", "c", "d"].map((sub) => (
                              <div key={sub} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                                <span className="text-xs font-bold uppercase text-slate-600">Ý {sub})</span>
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStudentAnswers((prev) => ({ ...prev, [q.id]: { ...cur, [sub]: "True" } }))
                                    }
                                    className={`px-2 py-0.5 rounded text-xs font-bold ${
                                      cur[sub] === "True" ? "bg-teal-600 text-white" : "bg-white border border-slate-200 text-slate-600"
                                    }`}
                                  >
                                    Đúng
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStudentAnswers((prev) => ({ ...prev, [q.id]: { ...cur, [sub]: "False" } }))
                                    }
                                    className={`px-2 py-0.5 rounded text-xs font-bold ${
                                      cur[sub] === "False" ? "bg-rose-600 text-white" : "bg-white border border-slate-200 text-slate-600"
                                    }`}
                                  >
                                    Sai
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {part3Qs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-amber-800 bg-amber-50 px-3 py-2 rounded-xl">
                    Phần III. Trắc nghiệm trả lời ngắn (0,5đ / câu)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {part3Qs.map((q) => (
                      <div key={q.id} className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 shrink-0">Câu {q.num}:</span>
                        <input
                          type="text"
                          value={studentAnswers[q.id] || ""}
                          onChange={(e) => setStudentAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Nhập số..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-teal-800 focus:border-teal-500 outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ResourceViewerSection({ title, items, selectedItem, setSelectedItem, openVideoAt }) {
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      {selectedItem ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="font-bold text-lg text-slate-900">{selectedItem.title}</h3>
            <div className="flex gap-2">
              {selectedItem.videoUrl && (
                <button
                  onClick={() => openVideoAt(selectedItem.title, selectedItem.videoUrl, 0)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Mở Video bài giảng
                </button>
              )}
              <button
                onClick={() => setSelectedItem(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                ← Quay lại danh sách
              </button>
            </div>
          </div>
          {selectedItem.driveLink ? (
            <iframe src={selectedItem.driveLink} title={selectedItem.title} className="w-full h-[72vh] rounded-xl border border-slate-200" />
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">Mục này học trực tiếp qua Video bài giảng (chưa đính kèm PDF).</p>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((item) => (
            <div key={item.id || item.maCD} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-slate-900">{item.title}</h3>
                {item.description && <p className="text-xs text-slate-500 mt-1">{item.description}</p>}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                {item.videoUrl && (
                  <button
                    onClick={() => openVideoAt(item.title, item.videoUrl, 0)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" /> Xem Video
                  </button>
                )}
                {item.driveLink && (
                  <button
                    onClick={() => setSelectedItem(item)}
                    className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> Đọc tài liệu PDF
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StudentHistoryTab({ results, exams, openVideoAt }) {
  if (results.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
        Bạn chưa hoàn thành bài thi thử nào. Hãy chuyển sang tab <strong>Thi thử & Luyện đề</strong> để bắt đầu nhé!
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {results.map((r) => {
        const exam = exams.find((e) => e.maDe === r.maDe);
        return (
          <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">{r.tenDe}</h3>
                <p className="text-xs text-slate-500">Nộp lúc: {r.submittedAt} • Thời gian làm: {r.durationMinutes} phút</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-4 py-1.5 rounded-full bg-emerald-600 text-white font-extrabold text-sm">
                  {r.totalScore} / 10 điểm
                </span>
                {exam?.videoId && (
                  <button
                    onClick={() => openVideoAt(r.tenDe, exam.videoId, 0)}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-1"
                  >
                    <Video className="w-3.5 h-3.5" /> Video chữa đề
                  </button>
                )}
              </div>
            </div>
            {r.aiFeedback && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-slate-700 whitespace-pre-line">
                <strong className="text-amber-900">Nhận xét của thầy: </strong>
                {r.aiFeedback}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  const map = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    sky: "bg-sky-50 text-sky-700 border-sky-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    purple: "bg-purple-50 text-purple-700 border-purple-200"
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center gap-3.5">
      <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${map[color]}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-xl font-extrabold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function ToastBanner({ toast }) {
  return (
    <div
      className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold flex items-center gap-2 ${
        toast.type === "error" ? "bg-rose-600 text-white" : "bg-slate-900 text-white"
      }`}
    >
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      <span>{toast.message}</span>
    </div>
  );
}

function VideoModal({ modal, onClose }) {
  if (!modal.open) return null;
  const embedSrc = `https://www.youtube.com/embed/${modal.videoId}?start=${modal.startSec}&autoplay=1`;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 truncate">
            <Video className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-bold text-sm truncate">{modal.title}</span>
            {modal.startSec > 0 && (
              <span className="px-2 py-0.5 rounded bg-rose-600 text-xs font-mono">
                Tua tới {formatSeconds(modal.startSec)}
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="aspect-video bg-black">
          <iframe
            src={embedSrc}
            title={modal.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
