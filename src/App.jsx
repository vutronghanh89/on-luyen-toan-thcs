import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  BookOpen, CheckCircle2, Clock, FileText, GraduationCap, Key, LayoutDashboard,
  LogOut, Play, Plus, RefreshCw, Save, Search, Settings, ShieldCheck,
  Sparkles, Trash2, Trophy, Upload, UserCheck, Users, Video, X, AlertCircle,
  ChevronRight, ChevronDown, ChevronUp, Award, BarChart3, FolderOpen, Edit3, Eye,
  CloudUpload, Bot, Hand, Download, ArrowUpDown, Activity, Crown
} from "lucide-react";
import {
  loadAppState,
  saveAppState,
  resetAppState,
  syncWithGoogleSheets,
  uploadExamFilesToGoogleDrive,
  updateExamFilesInGoogleDrive,
  deleteExamFromGoogleDrive,
  uploadTopicFileToGoogleDrive,
  updateTopicInGoogleDrive,
  deleteTopicFromGoogleDrive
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

function formatDurationVi(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (mins === 0) return "0 phút";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ (${mins} phút)`;
  return `${h}g ${m}p (${mins} phút)`;
}

function normalizeExam(ex) {
  if (!ex || typeof ex !== "object") return ex;
  const maDe = String(ex.maDe || ex.MaDe || "").trim();
  const tenDe = String(ex.tenDe || ex.TenDe || "").trim();
  const chuyenDe = String(ex.chuyenDe || ex.ChuyenDe || "Tổng hợp").trim();
  const thoiGian = Number(ex.thoiGian ?? ex.ThoiGianLamBai) || 90;
  const ngayTao = String(ex.ngayTao || ex.NgayTao || "").trim();
  const trangThai = String(ex.trangThai || ex.TrangThai || "Đã tạo xong").trim();
  const cheDoRaw = String(ex.answerMode || ex.CheDoDapAn || "").toLowerCase();
  const answerMode = cheDoRaw.includes("thủ") || cheDoRaw === "manual" ? "manual" : "auto";
  const rawVideo = ex.videoId || ex.VideoID_Youtube || ex.videoUrl || "";
  const videoId = extractYouTubeId(rawVideo) || String(rawVideo || "").trim();
  const videoDesc = String(ex.videoDesc || ex.MoTaMocThoiGian || "").trim();
  const pdfDeDriveId = normalizeDrivePreviewUrl(ex.pdfDeDriveId || ex.LinkFileDe_Drive || "");
  const pdfDapAnDriveId = normalizeDrivePreviewUrl(
    ex.pdfDapAnDriveId || ex.LinkFileDapAn_Drive || ex.pdfDeDriveId || ex.LinkFileDe_Drive || ""
  );
  const driveFolderUrl = String(ex.driveFolderUrl || ex.ThuMucDrive_URL || "").trim();

  const rawQuestions = Array.isArray(ex.questions) ? ex.questions : [];
  const questions = rawQuestions
    .map((q) => {
      const partRaw = q.part ?? q.Phan ?? 1;
      const part = Number(String(partRaw).replace(/[^0-9]/g, "")) || 1;
      const num = Number(q.num ?? q.CauSo) || 0;
      let ans = q.answer ?? q.DapAnDung ?? "";
      if (part === 2 && typeof ans === "string" && ans.trim().startsWith("{")) {
        try {
          ans = JSON.parse(ans);
        } catch (e) {}
      }
      return {
        ...q,
        id: q.id || `P${part}_C${num}`,
        part,
        num,
        topic: String(q.topic || q.ChuyenDeCau || "").trim(),
        answer: ans,
        timestampSec: Number(q.timestampSec ?? q.MocThoiGianGiay) || 0
      };
    })
    .sort((a, b) => (a.part !== b.part ? a.part - b.part : a.num - b.num));

  return {
    ...ex,
    maDe,
    tenDe,
    chuyenDe,
    thoiGian,
    ngayTao,
    trangThai,
    answerMode,
    videoId,
    videoDesc,
    pdfDeDriveId,
    pdfDapAnDriveId,
    driveFolderUrl,
    questions
  };
}

function getExamSortTime(exam) {
  if (!exam) return 0;
  const idDigits = String(exam.maDe || "").replace(/\D/g, "");
  if (idDigits.length >= 10) {
    const ts = Number(idDigits);
    if (Number.isFinite(ts) && ts > 0) return ts;
  }
  const dateStr = String(exam.ngayTao || "").trim();
  const fullMatch = dateStr.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (fullMatch) {
    const [, hh, mm, ss = "0", d, m, y] = fullMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)).getTime();
  }
  const dateOnly = dateStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dateOnly) {
    const [, d, m, y] = dateOnly;
    return new Date(Number(y), Number(m) - 1, Number(d)).getTime();
  }
  return 0;
}

export default function App() {
  const [appState, setAppState] = useState(() => {
    const s = loadAppState();
    return {
      ...s,
      exams: Array.isArray(s.exams) ? s.exams.map(normalizeExam) : []
    };
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [toast, setToast] = useState(null);

  // Đăng nhập
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const initialSyncPromiseRef = useRef(null);
  const lastSyncAtRef = useRef(0);
  const lastInteractionRef = useRef(Date.now());
  const sessionActiveMinutesRef = useRef(0);
  const appStateRef = useRef(appState);

  useEffect(() => {
    appStateRef.current = appState;
  }, [appState]);

  // Tab điều hướng
  const [adminTab, setAdminTab] = useState("overview");
  const [studentTab, setStudentTab] = useState("exams");
  const [examSortMode, setExamSortMode] = useState("newest");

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

  // Theo dõi thời gian hoạt động trực tuyến thực tế của học sinh (mỗi phút khi đang mở web & tương tác)
  useEffect(() => {
    if (!currentUser || currentUser.role !== "STUDENT") return;

    sessionActiveMinutesRef.current = 0;
    lastInteractionRef.current = Date.now();

    const markActive = () => {
      lastInteractionRef.current = Date.now();
    };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    let tickCount = 0;
    const interval = setInterval(() => {
      const isVisible = document.visibilityState === "visible";
      const isRecentlyActive = Date.now() - lastInteractionRef.current < 5 * 60 * 1000;
      if (!isVisible || !isRecentlyActive) return;

      tickCount += 1;
      sessionActiveMinutesRef.current += 1;
      const nowStr = new Date().toLocaleString("vi-VN");

      setAppState((prev) => {
        const next = {
          ...prev,
          users: prev.users.map((u) =>
            u.id === currentUser.id
              ? {
                  ...u,
                  totalTimeMinutes: (Number(u.totalTimeMinutes) || 0) + 1,
                  lastActiveAt: nowStr
                }
              : u
          )
        };
        if (tickCount % 3 === 0 && next.settings?.gasApiUrl) {
          const updatedMe = next.users.find((u) => u.id === currentUser.id);
          if (updatedMe) {
            syncWithGoogleSheets(
              next.settings.gasApiUrl,
              "UPDATE_USER_ACTIVITY",
              {
                id: updatedMe.id,
                username: updatedMe.username,
                totalTimeMinutes: updatedMe.totalTimeMinutes
              },
              15000,
              true
            );
          }
        }
        return next;
      });
    }, 60000);

    const handleVisibilityFlush = () => {
      if (document.visibilityState === "hidden") {
        const latest = appStateRef.current;
        const me = latest?.users?.find((u) => u.id === currentUser.id);
        if (latest?.settings?.gasApiUrl && me) {
          syncWithGoogleSheets(
            latest.settings.gasApiUrl,
            "UPDATE_USER_ACTIVITY",
            {
              id: me.id,
              username: me.username,
              totalTimeMinutes: me.totalTimeMinutes
            },
            15000,
            true
          );
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityFlush);

    return () => {
      clearInterval(interval);
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      document.removeEventListener("visibilitychange", handleVisibilityFlush);
    };
  }, [currentUser?.id, currentUser?.role]);

  // Tự động kéo dữ liệu mới nhất từ Google Sheets khi mở web (và tái sử dụng kết quả này khi bấm Đăng nhập)
  useEffect(() => {
    if (appState.settings.gasApiUrl) {
      const p = syncWithGoogleSheets(appState.settings.gasApiUrl, "GET_STATE", null, 15000).then((res) => {
        if (res && res.success && res.data) {
          lastSyncAtRef.current = Date.now();
          setAppState((prev) => ({
            ...res.data,
            exams: Array.isArray(res.data.exams)
              ? res.data.exams.map(normalizeExam)
              : prev.exams,
            lessons: Array.isArray(res.data.lessons) && res.data.lessons.length > 0
              ? res.data.lessons
              : prev.lessons,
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

  const updateStateAndSync = (updater, syncMode = "LOCAL_ONLY") => {
    setAppState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      const gasUrl = next.settings?.gasApiUrl;
      if (gasUrl && syncMode !== "LOCAL_ONLY") {
        if (syncMode === "SETTINGS") {
          syncWithGoogleSheets(gasUrl, "SAVE_SETTINGS", {
            appTitle: next.settings.appTitle,
            schoolName: next.settings.schoolName,
            driveRootFolderId: next.settings.driveRootFolderId
          });
        } else if (syncMode === "USERS") {
          syncWithGoogleSheets(gasUrl, "SYNC_USERS", { users: next.users });
        } else if (syncMode === "LESSONS") {
          syncWithGoogleSheets(gasUrl, "SAVE_LESSONS", { lessons: next.lessons });
        } else if (syncMode === "TOPICS") {
          syncWithGoogleSheets(gasUrl, "SAVE_TOPICS", { topics: next.topics });
        }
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
        const res = initialSyncPromiseRef.current
          ? await initialSyncPromiseRef.current
          : await syncWithGoogleSheets(appState.settings.gasApiUrl, "GET_STATE", null, 15000);
        if (res && res.success && res.data) {
          lastSyncAtRef.current = Date.now();
          latestState = {
            ...res.data,
            exams: Array.isArray(res.data.exams)
              ? res.data.exams.map(normalizeExam)
              : appState.exams,
            lessons: Array.isArray(res.data.lessons) && res.data.lessons.length > 0
              ? res.data.lessons
              : appState.lessons,
            settings: {
              ...appState.settings,
              ...(res.data.settings || {}),
              gasApiUrl: appState.settings.gasApiUrl
            }
          };
          setAppState(latestState);
        }
      }

      const u = (latestState.users || []).find(
        (item) =>
          String(item.username || "").trim().toLowerCase() === loginUsername.trim().toLowerCase() &&
          String(item.password ?? "") === String(loginPassword)
      );
      if (!u) {
        if (!latestState.users || latestState.users.length === 0) {
          setLoginError("Không thể tải danh sách tài khoản từ Google Sheets. Vui lòng tải lại trang hoặc kiểm tra cấu hình Apps Script!");
        } else {
          setLoginError("Sai tên đăng nhập hoặc mật khẩu!");
        }
        return;
      }
      if (u.status !== "Hoạt động") {
        setLoginError("Tài khoản của bạn đang bị khóa. Vui lòng liên hệ giáo viên!");
        return;
      }
      setLoginError("");
      const nowStr = new Date().toLocaleString("vi-VN");
      const nextLoginCount = (Number(u.loginCount) || 0) + 1;
      setAppState((prev) => ({
        ...prev,
        users: prev.users.map((item) =>
          item.id === u.id
            ? { ...item, lastLoginAt: nowStr, lastActiveAt: nowStr, loginCount: nextLoginCount }
            : item
        )
      }));
      if (latestState.settings?.gasApiUrl) {
        syncWithGoogleSheets(latestState.settings.gasApiUrl, "UPDATE_USER_ACTIVITY", {
          id: u.id,
          username: u.username,
          lastLoginAt: nowStr,
          loginCount: nextLoginCount
        });
      }
      setCurrentUser({ ...u, lastLoginAt: nowStr, lastActiveAt: nowStr, loginCount: nextLoginCount });
      setActiveExam(null);
      setSubmittedResult(null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    const latest = appStateRef.current;
    const me = latest?.users?.find((u) => u.id === currentUser?.id);
    if (currentUser?.role === "STUDENT" && latest?.settings?.gasApiUrl && me) {
      syncWithGoogleSheets(
        latest.settings.gasApiUrl,
        "UPDATE_USER_ACTIVITY",
        {
          id: me.id,
          username: me.username,
          totalTimeMinutes: me.totalTimeMinutes
        },
        15000,
        true
      );
    }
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
      studentClass: currentUser.studentClass || "",
      maDe: activeExam.maDe,
      tenDe: activeExam.tenDe,
      totalScore,
      scoreP1: Math.round(scoreP1 * 100) / 100,
      scoreP2: Math.round(scoreP2 * 100) / 100,
      scoreP3: Math.round(scoreP3 * 100) / 100,
      correctCount,
      wrongCount,
      totalQuestions: activeExam.questions.length,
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

    const uncountedMinutes = Math.max(0, durationMinutes - sessionActiveMinutesRef.current);
    sessionActiveMinutesRef.current += uncountedMinutes;

    const nextExamsCompleted = (Number(currentUser.examsCompleted) || 0) + 1;
    const nextTotalTime = (Number(currentUser.totalTimeMinutes) || 0) + uncountedMinutes;
    setAppState((prev) => ({
      ...prev,
      results: [finalResult, ...prev.results],
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              examsCompleted: (Number(u.examsCompleted) || 0) + 1,
              totalTimeMinutes: (Number(u.totalTimeMinutes) || 0) + uncountedMinutes,
              lastActiveAt: new Date().toLocaleString("vi-VN")
            }
          : u
      )
    }));
    if (appState.settings?.gasApiUrl) {
      syncWithGoogleSheets(appState.settings.gasApiUrl, "SUBMIT_EXAM_RESULT", {
        result: finalResult,
        userUpdate: {
          id: currentUser.id,
          username: currentUser.username,
          examsCompleted: nextExamsCompleted,
          totalTimeMinutes: nextTotalTime,
          latestScore: finalResult.totalScore
        }
      });
    }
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
                autoCapitalize="none"
                autoCorrect="off"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Nhập tên tài khoản"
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

                {(() => {
                  const totalExams = appState.exams.length;
                  const videoExamsCount = appState.exams.filter((e) => Boolean(e.videoId)).length;
                  const sortedExams = [...appState.exams]
                    .filter((e) => (examSortMode === "video-only" ? Boolean(e.videoId) : true))
                    .sort((a, b) => {
                      const timeDiff = getExamSortTime(b) - getExamSortTime(a);
                      if (examSortMode === "oldest") return -timeDiff;
                      if (examSortMode === "video-first") {
                        const aHas = a.videoId ? 1 : 0;
                        const bHas = b.videoId ? 1 : 0;
                        if (bHas !== aHas) return bHas - aHas;
                      }
                      return timeDiff;
                    });
                  const sortOptions = [
                    { id: "newest", label: "Mới nhất" },
                    { id: "video-first", label: "Ưu tiên có video" },
                    { id: "video-only", label: `Chỉ có video (${videoExamsCount})` },
                    { id: "oldest", label: "Cũ nhất" }
                  ];
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm">
                        <div className="text-xs sm:text-sm text-slate-600 font-medium flex items-center gap-2">
                          <ArrowUpDown className="w-4 h-4 text-teal-600 shrink-0" />
                          <span>
                            Hiển thị <strong className="text-slate-900">{sortedExams.length}</strong>/{totalExams} đề
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {sortOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setExamSortMode(opt.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                                examSortMode === opt.id
                                  ? opt.id.startsWith("video")
                                    ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                                    : "bg-teal-600 text-white border-teal-600 shadow-sm"
                                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {sortedExams.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                          Hiện chưa có đề thi nào gắn video giải đề.
                        </div>
                      ) : (
                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {sortedExams.map((exam) => (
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

                      <div className="space-y-2.5">
                        <button
                          onClick={() => handleStartExam(exam)}
                          className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition"
                        >
                          <Play className="w-4 h-4" /> Bắt đầu làm bài
                        </button>
                        {exam.videoId && (
                          <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                            <Video className="w-3.5 h-3.5 shrink-0" />
                            <span>Có video giải đề</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                        </div>
                      )}
                    </>
                  );
                })()}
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
  const [driveRootId, setDriveRootId] = useState(appState.settings.driveRootFolderId || "1iWDXkW5Aynii_n0o2gKdnyGj4K5lUa6T");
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
    }), "SETTINGS");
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
        exams: Array.isArray(res.data.exams) ? res.data.exams.map(normalizeExam) : prev.exams,
        lessons: Array.isArray(res.data.lessons) && res.data.lessons.length > 0 ? res.data.lessons : prev.lessons,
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
                placeholder="1iWDXkW5Aynii_n0o2gKdnyGj4K5lUa6T"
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
  const [hasExtractedAI, setHasExtractedAI] = useState(false);
  const [saveExamError, setSaveExamError] = useState("");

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

      let finalVideoId = "";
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
      let finalVideoDesc = "";
      if (editVideoDesc.trim() !== "") {
        finalVideoDesc = editVideoDesc.trim();
        const localTs = parseTimestampsLocally(finalVideoDesc);
        const parsedTs = localTs.length > 0
          ? localTs
          : (appState.settings.geminiApiKey ? await parseTimestampsWithAI(appState.settings.geminiApiKey, finalVideoDesc) : []);
        updatedQuestions = applyParsedTimestampsToList(updatedQuestions, parsedTs);
      } else if (!finalVideoId) {
        updatedQuestions = updatedQuestions.map((q) => ({ ...q, timestampSec: 0 }));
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
                videoUrl: finalVideoId ? (item.videoUrl || "") : "",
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
      setHasExtractedAI(true);
      setSaveExamError("");
      setIsReadingAI(false);
      if (!silent) {
        showToast(`Gemini AI đã đọc xong ${newList.length} câu đáp án! Thầy kiểm tra lại bên dưới nhé.`);
      }
      return newList;
    } catch (err) {
      const msg = err.message || "Lỗi đọc đáp án bằng Gemini AI";
      setIsReadingAI(false);
      setSaveExamError(msg);
      showToast(msg, "error");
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
    setSaveExamError("");
    if (!tenDe.trim()) {
      setSaveExamError("Vui lòng nhập tên đề thi!");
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
    if (answerMode === "auto" && fileDapAnObj && !hasExtractedAI) {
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

    // Đồng bộ lên Google Drive & Google Sheet (kể cả khi chỉ dán link Drive hoặc tải file từ máy)
    if (fileDeObj || fileDapAnObj || appState.settings.gasApiUrl) {
      if ((fileDeObj || fileDapAnObj) && !appState.settings.gasApiUrl) {
        showToast("Thầy đang chọn tệp tải lên từ máy nhưng chưa nhập URL Google Apps Script trong mục 'Tổng quan & API'!", "error");
        return;
      }
      if (appState.settings.gasApiUrl) {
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
              videoDesc,
              answerMode,
              pdfDeDriveId: finalPdfDeUrl,
              pdfDapAnDriveId: finalPdfDapAnUrl,
              driveRootFolderId: appState.settings.driveRootFolderId,
              questions: finalQuestions
            },
            fileDeObj,
            fileDapAnObj
          );
          if (uploadRes.pdfDePreviewUrl) finalPdfDeUrl = uploadRes.pdfDePreviewUrl;
          if (uploadRes.pdfDapAnPreviewUrl) finalPdfDapAnUrl = uploadRes.pdfDapAnPreviewUrl;
          folderDriveUrl = uploadRes.folderUrl || "";
          showToast("Đã đồng bộ đề thi & đáp án chuẩn lên Google Drive và Google Sheet!");
        } catch (err) {
          setIsUploadingDrive(false);
          setSaveExamError(err.message || "Lỗi tải đề lên Google Drive & Sheet!");
          showToast(err.message, "error");
          return;
        }
        setIsUploadingDrive(false);
      }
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
    setHasExtractedAI(false);
    setSaveExamError("");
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
                  onChange={(e) => {
                    setFileDapAnObj(e.target.files?.[0] || null);
                    setHasExtractedAI(false);
                    setSaveExamError("");
                  }}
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

          {saveExamError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{saveExamError}</span>
            </div>
          )}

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
                        if (appState.settings.gasApiUrl) {
                          deleteExamFromGoogleDrive(appState.settings.gasApiUrl, {
                            maDe: exam.maDe,
                            driveFolderUrl: exam.driveFolderUrl || "",
                            pdfDeDriveId: exam.pdfDeDriveId || "",
                            pdfDapAnDriveId: exam.pdfDapAnDriveId || "",
                            driveRootFolderId: appState.settings.driveRootFolderId
                          });
                        }
                        updateStateAndSync((prev) => ({
                          ...prev,
                          exams: prev.exams.filter((x) => x.maDe !== exam.maDe)
                        }));
                        showToast("Đã xóa đề thi khỏi hệ thống & Google Sheet!");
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
                <label className="block text-sm font-bold text-slate-800 mb-1">Link Video chữa bài YouTube (Xóa trống để gỡ video)</label>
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
    updateStateAndSync((prev) => ({ ...prev, lessons: [newItem, ...prev.lessons] }), "LESSONS");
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
                      }), "LESSONS");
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
  const [fileTaiLieuObj, setFileTaiLieuObj] = useState(null);
  const [isUploadingTopic, setIsUploadingTopic] = useState(false);
  const fileInputRef = useRef(null);

  // Modal Chỉnh sửa chuyên đề
  const [editingTopic, setEditingTopic] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editVideoUrl, setEditVideoUrl] = useState("");
  const [editDriveLink, setEditDriveLink] = useState("");
  const [editFileObj, setEditFileObj] = useState(null);
  const [isUpdatingTopic, setIsUpdatingTopic] = useState(false);
  const editFileInputRef = useRef(null);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const maCD = "CD" + Date.now();
    const createdAt = new Date().toLocaleDateString("vi-VN");
    let finalDriveLink = normalizeDrivePreviewUrl(driveLink);
    let driveFolderUrl = "";
    let fileName = fileTaiLieuObj ? fileTaiLieuObj.name : "";

    setIsUploadingTopic(true);
    try {
      const gasUrl = (appState.settings?.gasApiUrl || "").trim();
      if (fileTaiLieuObj) {
        if (!gasUrl) {
          throw new Error("Vui lòng cấu hình URL Google Apps Script Web App trong mục 'Tổng quan & API' trước khi tải file lên!");
        }
        const uploadRes = await uploadTopicFileToGoogleDrive(
          gasUrl,
          {
            maCD,
            title: title.trim(),
            description: description.trim(),
            videoUrl: videoUrl.trim(),
            driveLink: finalDriveLink,
            createdAt,
            driveRootFolderId: appState.settings?.driveRootFolderId || ""
          },
          fileTaiLieuObj
        );
        finalDriveLink = normalizeDrivePreviewUrl(uploadRes.driveLink || finalDriveLink);
        driveFolderUrl = uploadRes.driveFolderUrl || "";
        fileName = uploadRes.fileName || fileName;
      }

      const newItem = {
        maCD,
        title: title.trim(),
        description: description.trim(),
        videoUrl: videoUrl.trim(),
        driveLink: finalDriveLink,
        driveFolderUrl,
        fileName,
        createdAt,
        status: "Đang hiển thị",
        hasFile: Boolean(finalDriveLink)
      };

      updateStateAndSync((prev) => ({ ...prev, topics: [newItem, ...prev.topics] }));
      setTitle("");
      setDescription("");
      setVideoUrl("");
      setDriveLink("");
      setFileTaiLieuObj(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      showToast(
        fileTaiLieuObj
          ? "Đã tải tài liệu lên Google Drive & lưu vào tab ChuyenDe!"
          : "Đã thêm chuyên đề mới & đồng bộ tab ChuyenDe!"
      );
    } catch (err) {
      showToast(err.message || "Lỗi khi tải file chuyên đề lên Drive!", "error");
    } finally {
      setIsUploadingTopic(false);
    }
  };

  const openEditModal = (topic) => {
    setEditingTopic(topic);
    setEditTitle(topic.title || "");
    setEditDescription(topic.description || "");
    setEditVideoUrl(topic.videoUrl || "");
    setEditDriveLink(topic.driveLink || "");
    setEditFileObj(null);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
  };

  const handleUpdateTopic = async (e) => {
    e.preventDefault();
    if (!editingTopic || !editTitle.trim()) return;

    setIsUpdatingTopic(true);
    try {
      const gasUrl = (appState.settings?.gasApiUrl || "").trim();
      let finalDriveLink = normalizeDrivePreviewUrl(editDriveLink);
      let finalFolderUrl = editingTopic.driveFolderUrl || "";
      let finalFileName = editFileObj ? editFileObj.name : (editingTopic.fileName || "");

      if (gasUrl && (editFileObj || editingTopic.driveFolderUrl)) {
        const updateRes = await updateTopicInGoogleDrive(
          gasUrl,
          {
            maCD: editingTopic.maCD,
            title: editTitle.trim(),
            description: editDescription.trim(),
            videoUrl: editVideoUrl.trim(),
            driveLink: finalDriveLink,
            oldDriveLink: editingTopic.driveLink || "",
            driveFolderUrl: finalFolderUrl,
            fileName: finalFileName,
            createdAt: editingTopic.createdAt || new Date().toLocaleDateString("vi-VN"),
            driveRootFolderId: appState.settings?.driveRootFolderId || ""
          },
          editFileObj
        );
        if (updateRes?.driveLink) finalDriveLink = normalizeDrivePreviewUrl(updateRes.driveLink);
        if (updateRes?.driveFolderUrl) finalFolderUrl = updateRes.driveFolderUrl;
        if (updateRes?.fileName) finalFileName = updateRes.fileName;
      } else if (editFileObj && !gasUrl) {
        throw new Error("Vui lòng cấu hình URL Google Apps Script Web App trước khi tải file lên!");
      }

      updateStateAndSync((prev) => ({
        ...prev,
        topics: prev.topics.map((item) =>
          item.maCD === editingTopic.maCD
            ? {
                ...item,
                title: editTitle.trim(),
                description: editDescription.trim(),
                videoUrl: editVideoUrl.trim(),
                driveLink: finalDriveLink,
                driveFolderUrl: finalFolderUrl,
                fileName: finalFileName,
                hasFile: Boolean(finalDriveLink)
              }
            : item
        )
      }));

      setEditingTopic(null);
      setEditFileObj(null);
      showToast("Đã cập nhật chuyên đề & đồng bộ tab ChuyenDe!");
    } catch (err) {
      showToast(err.message || "Lỗi cập nhật chuyên đề!", "error");
    } finally {
      setIsUpdatingTopic(false);
    }
  };

  const handleDeleteTopic = async (topic) => {
    if (!window.confirm(`Bạn có chắc muốn xóa chuyên đề "${topic.title}" không?`)) return;
    const gasUrl = (appState.settings?.gasApiUrl || "").trim();
    if (gasUrl) {
      deleteTopicFromGoogleDrive(gasUrl, {
        maCD: topic.maCD,
        driveLink: topic.driveLink || "",
        driveFolderUrl: topic.driveFolderUrl || "",
        driveRootFolderId: appState.settings?.driveRootFolderId || ""
      });
    }
    updateStateAndSync((prev) => ({
      ...prev,
      topics: prev.topics.filter((x) => x.maCD !== topic.maCD)
    }));
    showToast("Đã xóa chuyên đề khỏi hệ thống & tab ChuyenDe!");
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              Thêm Chuyên đề Ôn tập mới (Đồng bộ tab <code className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded text-xs">ChuyenDe</code>)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hỗ trợ tải trực tiếp tệp <strong>.PDF</strong> hoặc <strong>.DOCX</strong> từ máy tính lên Google Drive (tự động chuyển DOCX sang PDF) hoặc dán link Drive có sẵn.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên chuyên đề *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Chuyên đề 3: Giải bài toán bằng cách lập phương trình"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Link Video YouTube bài giảng</label>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... hoặc https://youtu.be/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-500 outline-none"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3.5 items-start">
          <div className="p-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40">
            <label className="block text-xs font-bold text-emerald-900 mb-1.5 flex items-center gap-1.5">
              <CloudUpload className="w-4 h-4 text-emerald-600" />
              Tải tệp tài liệu chuyên đề từ máy tính (.PDF / .DOCX)
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setFileTaiLieuObj(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
              />
              {fileTaiLieuObj && (
                <button
                  type="button"
                  onClick={() => {
                    setFileTaiLieuObj(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  title="Bỏ chọn tệp"
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-rose-600 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {fileTaiLieuObj && (
              <p className="text-[11px] text-emerald-700 font-semibold mt-1.5 truncate">
                Đã chọn: {fileTaiLieuObj.name} ({(fileTaiLieuObj.size / 1024 / 1024).toFixed(2)} MB)
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Hoặc dán Link tài liệu PDF Google Drive có sẵn
            </label>
            <input
              type="text"
              value={driveLink}
              disabled={Boolean(fileTaiLieuObj)}
              onChange={(e) => setDriveLink(e.target.value)}
              placeholder={
                fileTaiLieuObj
                  ? "Đang ưu tiên tệp tải trực tiếp từ máy tính..."
                  : "https://drive.google.com/file/d/.../view"
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-100 disabled:text-slate-400"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Nếu bạn chọn tệp ở khung bên trái, hệ thống sẽ tự tạo link Drive và lưu vào cột <code>LinkTaiLieu_Drive</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả ngắn nội dung trọng tâm của chuyên đề..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="submit"
            disabled={isUploadingTopic}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shrink-0 shadow-sm"
          >
            {isUploadingTopic ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Đang tải lên Drive & lưu Sheet...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Tải lên & Lưu chuyên đề
              </>
            )}
          </button>
        </div>
      </form>

      <div className="grid md:grid-cols-2 gap-4">
        {appState.topics.map((t) => (
          <div key={t.maCD} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[11px] font-bold">
                      {t.maCD}
                    </span>
                    {t.createdAt && (
                      <span className="text-[11px] text-slate-400">• {t.createdAt}</span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-900 leading-snug">{t.title}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEditModal(t)}
                    title="Chỉnh sửa / Thay tệp tài liệu"
                    className="text-slate-400 hover:text-amber-600 p-1.5 rounded-lg hover:bg-amber-50"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteTopic(t)}
                    title="Xóa chuyên đề"
                    className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {t.description && <p className="text-xs text-slate-500 mt-1.5">{t.description}</p>}
              {t.fileName && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-100 text-sky-800 text-[11px] font-medium max-w-full">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                  <span className="truncate">{t.fileName}</span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              {t.videoUrl && (
                <button
                  onClick={() => openVideoAt(t.title, t.videoUrl, 0)}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" /> Video giảng
                </button>
              )}
              {t.driveLink && (
                <a
                  href={t.driveLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" /> Xem PDF tài liệu
                </a>
              )}
              {t.driveFolderUrl && (
                <a
                  href={t.driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Thư mục Drive
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Modal Chỉnh sửa Chuyên đề */}
      {editingTopic && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                Chỉnh sửa Chuyên đề ({editingTopic.maCD})
              </h3>
              <button
                onClick={() => setEditingTopic(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateTopic} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên chuyên đề *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả nội dung trọng tâm</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Video YouTube</label>
                <input
                  type="text"
                  value={editVideoUrl}
                  onChange={(e) => setEditVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="p-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 space-y-2">
                <label className="block text-xs font-bold text-amber-900">
                  Thay tệp tài liệu mới (.PDF / .DOCX) — Tùy chọn
                </label>
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => setEditFileObj(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-600 file:text-white hover:file:bg-amber-700 cursor-pointer"
                />
                {editFileObj ? (
                  <p className="text-[11px] text-amber-800 font-semibold">
                    Tệp mới: {editFileObj.name} (sẽ tự động thay tệp cũ trên Drive)
                  </p>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Hoặc chỉnh sửa trực tiếp Link PDF Drive:
                    </label>
                    <input
                      type="text"
                      value={editDriveLink}
                      onChange={(e) => setEditDriveLink(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTopic(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingTopic}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {isUpdatingTopic ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      Lưu thay đổi
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
      updateStateAndSync((prev) => ({ ...prev, users: [...prev.users, newStu] }), "USERS");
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
    }), "USERS");
    showToast(`Đã chuyển tài khoản "${stu.username}" sang trạng thái ${nextStatus} và đồng bộ Google Sheets!`);
  };

  const handleDeleteStudent = (stu) => {
    if (!window.confirm(`Thầy có chắc chắn muốn xóa tài khoản "${stu.username}" (${stu.fullName}) không?`)) {
      return;
    }
    updateStateAndSync((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== stu.id)
    }), "USERS");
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
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [activityFilter, setActivityFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("bestScore"); // bestScore | activeMinutes | questionsCount | avgScore
  const [sortDir, setSortDir] = useState("desc"); // desc | asc
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const [logStudentFilter, setLogStudentFilter] = useState("ALL");
  const [logExamFilter, setLogExamFilter] = useState("ALL");
  const [logSortBy, setLogSortBy] = useState("newest"); // newest | highest
  const [reviewingAttempt, setReviewingAttempt] = useState(null);

  const studentAccounts = useMemo(
    () => (appState.users || []).filter((u) => u.role === "STUDENT"),
    [appState.users]
  );

  const availableClasses = useMemo(() => {
    const set = new Set();
    studentAccounts.forEach((u) => {
      if (u.studentClass && String(u.studentClass).trim()) {
        set.add(String(u.studentClass).trim());
      }
    });
    return Array.from(set).sort();
  }, [studentAccounts]);

  // Tổng hợp số liệu hoạt động, số đề, số câu & điểm thi từng lần cho từng tài khoản học sinh
  const studentAnalytics = useMemo(() => {
    const allResults = appState.results || [];
    return studentAccounts.map((stu) => {
      const matchedResults = allResults.filter(
        (r) =>
          r.studentId === stu.id ||
          (r.studentName &&
            stu.fullName &&
            r.studentName.trim().toLowerCase() === stu.fullName.trim().toLowerCase())
      );

      const attemptsCount = Math.max(matchedResults.length, Number(stu.examsCompleted) || 0);
      const uniqueExamsCount = new Set(matchedResults.map((r) => r.maDe || r.tenDe)).size;

      let totalQuestionsCount = 0;
      let answeredQuestionsCount = 0;
      let correctQuestionsCount = 0;

      matchedResults.forEach((r) => {
        if (Array.isArray(r.questionDetails) && r.questionDetails.length > 0) {
          totalQuestionsCount += r.questionDetails.length;
          r.questionDetails.forEach((q) => {
            if (q.part === 2 && q.userAnswer && typeof q.userAnswer === "object") {
              if (["a", "b", "c", "d"].some((k) => q.userAnswer[k] !== null && q.userAnswer[k] !== undefined)) {
                answeredQuestionsCount += 1;
              }
            } else if (q.userAnswer !== null && q.userAnswer !== undefined && String(q.userAnswer).trim() !== "") {
              answeredQuestionsCount += 1;
            }
          });
        } else {
          const fallbackTotal = (Number(r.correctCount) || 0) + (Number(r.wrongCount) || 0);
          totalQuestionsCount += fallbackTotal;
          answeredQuestionsCount += fallbackTotal;
        }
        correctQuestionsCount += Number(r.correctCount) || 0;
      });

      const accuracyRate =
        totalQuestionsCount > 0 ? Math.round((correctQuestionsCount / totalQuestionsCount) * 100) : 0;

      let bestScore = null;
      let bestAttempt = null;
      let sumScore = 0;

      matchedResults.forEach((r) => {
        const sc = Number(r.totalScore) || 0;
        sumScore += sc;
        if (bestScore === null || sc > bestScore) {
          bestScore = sc;
          bestAttempt = r;
        }
      });

      const avgScore =
        matchedResults.length > 0 ? Math.round((sumScore / matchedResults.length) * 100) / 100 : null;

      const activeMinutes = Math.max(0, Number(stu.totalTimeMinutes) || 0);
      const loginCount = Math.max(0, Number(stu.loginCount) || 0);
      const hasLoggedIn =
        loginCount > 0 ||
        (stu.lastLoginAt && stu.lastLoginAt !== "Chưa đăng nhập" && String(stu.lastLoginAt).trim() !== "");

      return {
        ...stu,
        activeMinutes,
        loginCount,
        hasLoggedIn,
        matchedResults,
        attemptsCount,
        uniqueExamsCount,
        totalQuestionsCount,
        answeredQuestionsCount,
        correctQuestionsCount,
        accuracyRate,
        bestScore,
        bestAttempt,
        avgScore
      };
    });
  }, [studentAccounts, appState.results]);

  // Tính chỉ số dẫn đầu toàn hệ thống
  const highlights = useMemo(() => {
    const withScores = studentAnalytics.filter((s) => s.bestScore !== null);
    const sortedByBest = [...withScores].sort(
      (a, b) => (b.bestScore || 0) - (a.bestScore || 0) || (b.avgScore || 0) - (a.avgScore || 0)
    );
    const topScorer = sortedByBest[0] || null;
    const runnerUpScorer = sortedByBest[1] || null;

    const sortedByTime = [...studentAnalytics].sort(
      (a, b) => b.activeMinutes - a.activeMinutes || b.attemptsCount - a.attemptsCount
    );
    const mostActiveTime = sortedByTime[0] && sortedByTime[0].activeMinutes > 0 ? sortedByTime[0] : null;

    const sortedByQuestions = [...studentAnalytics].sort(
      (a, b) => b.totalQuestionsCount - a.totalQuestionsCount || b.attemptsCount - a.attemptsCount
    );
    const mostQuestions =
      sortedByQuestions[0] && (sortedByQuestions[0].totalQuestionsCount > 0 || sortedByQuestions[0].attemptsCount > 0)
        ? sortedByQuestions[0]
        : null;

    const totalClassQuestions = studentAnalytics.reduce((acc, s) => acc + s.totalQuestionsCount, 0);
    const totalClassMinutes = studentAnalytics.reduce((acc, s) => acc + s.activeMinutes, 0);
    const activeStudentsCount = studentAnalytics.filter((s) => s.attemptsCount > 0 || s.activeMinutes > 0).length;
    const inactiveStudentsCount = Math.max(0, studentAnalytics.length - activeStudentsCount);

    const allResults = appState.results || [];
    const classAvgScore =
      allResults.length > 0
        ? Math.round((allResults.reduce((acc, r) => acc + (Number(r.totalScore) || 0), 0) / allResults.length) * 100) /
          100
        : null;

    const maxMinutes = Math.max(1, ...studentAnalytics.map((s) => s.activeMinutes));
    const maxQuestions = Math.max(1, ...studentAnalytics.map((s) => s.totalQuestionsCount));

    return {
      topScorer,
      runnerUpScorer,
      mostActiveTime,
      mostQuestions,
      totalClassQuestions,
      totalClassMinutes,
      activeStudentsCount,
      inactiveStudentsCount,
      classAvgScore,
      maxMinutes,
      maxQuestions
    };
  }, [studentAnalytics, appState.results]);

  const handleToggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const filteredAndSortedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = studentAnalytics.filter((s) => {
      if (classFilter !== "ALL" && (s.studentClass || "") !== classFilter) return false;
      if (activityFilter === "DONE_EXAM" && s.attemptsCount === 0) return false;
      if (activityFilter === "NO_EXAM" && s.attemptsCount > 0) return false;
      if (activityFilter === "NEVER_LOGIN" && s.hasLoggedIn) return false;
      if (!q) return true;
      return (
        (s.fullName || "").toLowerCase().includes(q) ||
        (s.username || "").toLowerCase().includes(q) ||
        (s.studentClass || "").toLowerCase().includes(q)
      );
    });

    const mult = sortDir === "desc" ? -1 : 1;
    return [...list].sort((a, b) => {
      if (sortBy === "bestScore") {
        const va = a.bestScore !== null ? a.bestScore : -1;
        const vb = b.bestScore !== null ? b.bestScore : -1;
        if (va !== vb) return (va - vb) * mult;
        return (a.avgScore || 0) - (b.avgScore || 0);
      }
      if (sortBy === "activeMinutes") {
        if (a.activeMinutes !== b.activeMinutes) return (a.activeMinutes - b.activeMinutes) * mult;
        return (a.attemptsCount - b.attemptsCount) * mult;
      }
      if (sortBy === "questionsCount") {
        if (a.totalQuestionsCount !== b.totalQuestionsCount) {
          return (a.totalQuestionsCount - b.totalQuestionsCount) * mult;
        }
        return (a.attemptsCount - b.attemptsCount) * mult;
      }
      if (sortBy === "avgScore") {
        const va = a.avgScore !== null ? a.avgScore : -1;
        const vb = b.avgScore !== null ? b.avgScore : -1;
        return (va - vb) * mult;
      }
      return 0;
    });
  }, [studentAnalytics, searchQuery, classFilter, activityFilter, sortBy, sortDir]);

  const filteredAttemptsLog = useMemo(() => {
    const list = (appState.results || []).filter((r) => {
      if (logStudentFilter !== "ALL" && r.studentId !== logStudentFilter && r.studentName !== logStudentFilter) {
        return false;
      }
      if (logExamFilter !== "ALL" && r.maDe !== logExamFilter) return false;
      return true;
    });
    if (logSortBy === "highest") {
      return [...list].sort((a, b) => (Number(b.totalScore) || 0) - (Number(a.totalScore) || 0));
    }
    return list;
  }, [appState.results, logStudentFilter, logExamFilter, logSortBy]);

  const handleExportCsv = () => {
    const headers = [
      "Hạng",
      "Họ và tên",
      "Username",
      "Lớp",
      "Thời gian hoạt động (phút)",
      "Thời gian hoạt động",
      "Số lần đăng nhập",
      "Đăng nhập gần nhất",
      "Số lượt nộp đề",
      "Số đề khác nhau",
      "Tổng số câu đã làm",
      "Số câu đúng",
      "Tỉ lệ đúng (%)",
      "Điểm cao nhất",
      "Đề đạt điểm cao nhất",
      "Điểm trung bình",
      "Chi tiết điểm các lần thi"
    ];

    const escapeCsv = (val) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = filteredAndSortedStudents.map((s, idx) => {
      const scoresSummary =
        s.matchedResults.length > 0
          ? s.matchedResults.map((r) => `${r.tenDe}: ${r.totalScore}đ (${r.submittedAt})`).join(" | ")
          : "Chưa thi";
      return [
        idx + 1,
        s.fullName,
        s.username,
        s.studentClass || "",
        s.activeMinutes,
        formatDurationVi(s.activeMinutes),
        s.loginCount,
        s.lastLoginAt || "Chưa đăng nhập",
        s.attemptsCount,
        s.uniqueExamsCount,
        s.totalQuestionsCount,
        s.correctQuestionsCount,
        `${s.accuracyRate}%`,
        s.bestScore !== null ? s.bestScore : "Chưa thi",
        s.bestAttempt ? s.bestAttempt.tenDe : "",
        s.avgScore !== null ? s.avgScore : "",
        scoresSummary
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ThongKeHocTap_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getScoreBadgeClass = (score, isBest = false) => {
    const s = Number(score) || 0;
    if (isBest && s >= 8) return "bg-emerald-600 text-white border-emerald-700 shadow-xs";
    if (s >= 8) return "bg-emerald-50 text-emerald-800 border-emerald-300";
    if (s >= 6.5) return "bg-sky-50 text-sky-800 border-sky-300";
    if (s >= 5) return "bg-amber-50 text-amber-800 border-amber-300";
    return "bg-rose-50 text-rose-800 border-rose-300";
  };

  return (
    <div className="space-y-6">
      {/* 1. BỐN THẺ VINH DANH & TỔNG QUAN NHANH */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-4 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-100">Điểm cao nhất hệ thống</span>
            <Crown className="w-5 h-5 text-amber-200" />
          </div>
          {highlights.topScorer ? (
            <div className="mt-2">
              <p className="text-2xl font-extrabold">{highlights.topScorer.bestScore} / 10 điểm</p>
              <p className="text-sm font-bold mt-0.5 truncate">
                {highlights.topScorer.fullName} ({highlights.topScorer.studentClass || "HS"})
              </p>
              <p className="text-[11px] text-amber-100 truncate mt-0.5">
                Đạt tại: {highlights.topScorer.bestAttempt?.tenDe}
              </p>
              {highlights.runnerUpScorer && (
                <p className="text-[11px] text-amber-100/90 mt-1 pt-1 border-t border-white/20 truncate">
                  Á quân: {highlights.runnerUpScorer.fullName} ({highlights.runnerUpScorer.bestScore}đ)
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-amber-100 mt-3">Chưa có bài thi nào được nộp.</p>
          )}
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-2xl p-4 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">Học chăm chỉ nhất</span>
            <Clock className="w-5 h-5 text-emerald-200" />
          </div>
          {highlights.mostActiveTime ? (
            <div className="mt-2">
              <p className="text-2xl font-extrabold">{formatDurationVi(highlights.mostActiveTime.activeMinutes)}</p>
              <p className="text-sm font-bold mt-0.5 truncate">
                {highlights.mostActiveTime.fullName} ({highlights.mostActiveTime.studentClass || "HS"})
              </p>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                Đăng nhập {highlights.mostActiveTime.loginCount} lần • Tổng cả lớp: {formatDurationVi(highlights.totalClassMinutes)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-emerald-100 mt-3">Chưa ghi nhận thời gian học trực tuyến.</p>
          )}
        </div>

        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-4 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-100">Luyện nhiều đề & câu nhất</span>
            <Award className="w-5 h-5 text-blue-200" />
          </div>
          {highlights.mostQuestions ? (
            <div className="mt-2">
              <p className="text-2xl font-extrabold">
                {highlights.mostQuestions.attemptsCount} đề • {highlights.mostQuestions.totalQuestionsCount} câu
              </p>
              <p className="text-sm font-bold mt-0.5 truncate">
                {highlights.mostQuestions.fullName} ({highlights.mostQuestions.studentClass || "HS"})
              </p>
              <p className="text-[11px] text-blue-100 mt-0.5">
                Đúng {highlights.mostQuestions.correctQuestionsCount}/{highlights.mostQuestions.totalQuestionsCount} câu ({highlights.mostQuestions.accuracyRate}%) • Cả lớp: {highlights.totalClassQuestions} câu
              </p>
            </div>
          ) : (
            <p className="text-sm text-blue-100 mt-3">Chưa có học sinh nào hoàn thành câu hỏi.</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Mức độ tham gia lớp</span>
            <Activity className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="mt-2 space-y-1">
            <p className="text-2xl font-extrabold text-slate-900">
              {highlights.activeStudentsCount} / {studentAnalytics.length}{" "}
              <span className="text-xs font-semibold text-slate-500">tài khoản tích cực</span>
            </p>
            <p className="text-xs text-slate-600">
              Điểm TB toàn hệ thống:{" "}
              <span className="font-bold text-emerald-700">
                {highlights.classAvgScore !== null ? `${highlights.classAvgScore} điểm` : "Chưa có"}
              </span>
            </p>
            {highlights.inactiveStudentsCount > 0 && (
              <p className="text-[11px] font-semibold text-rose-600">
                Có {highlights.inactiveStudentsCount} tài khoản chưa học / chưa nộp đề nào
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 2. BẢNG THỐNG KÊ & XẾP HẠNG CHI TIẾT TỪNG TÀI KHOẢN HỌC SINH */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-emerald-600" />
                Bảng Thống Kê Hoạt Động, Số Đề - Số Câu & Điểm Thi Từng Tài Khoản
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Bấm vào các nút sắp xếp bên dưới để xem ngay tài khoản học nhiều nhất / ít nhất hoặc điểm cao nhất
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
            >
              <Download className="w-4 h-4" />
              Xuất Excel (.csv)
            </button>
          </div>

          {/* Bộ lọc & Sắp xếp */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên học sinh, username..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Tất cả lớp ({studentAnalytics.length} HS)</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Tất cả mức độ học</option>
              <option value="DONE_EXAM">Đã làm bài thi</option>
              <option value="NO_EXAM">Chưa làm bài nào (Học ít)</option>
              <option value="NEVER_LOGIN">Chưa từng đăng nhập</option>
            </select>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "bestScore", label: "Điểm cao nhất" },
                { id: "activeMinutes", label: "Thời gian học" },
                { id: "questionsCount", label: "Số đề & câu" },
                { id: "avgScore", label: "Điểm TB" }
              ].map((btn) => {
                const isActive = sortBy === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleToggleSort(btn.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1 transition ${
                      isActive
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    <span>{btn.label}</span>
                    <ArrowUpDown className="w-3 h-3" />
                    {isActive && (
                      <span className="text-[10px] text-emerald-300">
                        {sortDir === "desc" ? "↓Nhiều/Cao" : "↑Ít/Thấp"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase font-bold">
              <tr>
                <th className="p-3.5 w-14 text-center">Hạng</th>
                <th className="p-3.5 min-w-[190px]">Tài khoản học sinh</th>
                <th className="p-3.5 min-w-[185px]">Thời gian hoạt động</th>
                <th className="p-3.5 min-w-[185px]">Số đề & Số câu đã làm</th>
                <th className="p-3.5 min-w-[145px]">Điểm cao nhất</th>
                <th className="p-3.5 min-w-[260px]">Điểm thi các lần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAndSortedStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 text-sm">
                    Không tìm thấy tài khoản học sinh nào khớp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredAndSortedStudents.map((stu, index) => {
                  const rank = index + 1;
                  const timePct = Math.min(100, Math.round((stu.activeMinutes / highlights.maxMinutes) * 100));
                  const qPct = Math.min(100, Math.round((stu.totalQuestionsCount / highlights.maxQuestions) * 100));
                  const isExpanded = expandedStudentId === stu.id;

                  let activityBadge = { text: "Chưa hoạt động", cls: "bg-slate-100 text-slate-600" };
                  if (stu.activeMinutes >= 45 || stu.attemptsCount >= 3) {
                    activityBadge = { text: "Học tích cực", cls: "bg-emerald-100 text-emerald-800" };
                  } else if (stu.activeMinutes >= 15 || stu.attemptsCount >= 1) {
                    activityBadge = { text: "Khá đều", cls: "bg-sky-100 text-sky-800" };
                  } else if (stu.hasLoggedIn || stu.activeMinutes > 0) {
                    activityBadge = { text: "Học ít", cls: "bg-amber-100 text-amber-800" };
                  }

                  return (
                    <React.Fragment key={stu.id}>
                      <tr className="hover:bg-slate-50/90 transition align-top">
                        {/* Hạng */}
                        <td className="p-3.5 text-center">
                          {rank === 1 && sortDir === "desc" ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-400 text-slate-900 font-extrabold text-xs shadow-xs">
                              1
                            </span>
                          ) : rank === 2 && sortDir === "desc" ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-300 text-slate-900 font-extrabold text-xs">
                              2
                            </span>
                          ) : rank === 3 && sortDir === "desc" ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-700 text-white font-extrabold text-xs">
                              3
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-slate-500">#{rank}</span>
                          )}
                        </td>

                        {/* Tài khoản */}
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900">{stu.fullName}</p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono text-slate-700">@{stu.username}</span> • Lớp{" "}
                            <span className="font-semibold text-slate-700">{stu.studentClass || "9A4"}</span>
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Đăng nhập: <span className="font-semibold text-slate-600">{stu.loginCount} lần</span>
                            {stu.lastLoginAt && stu.lastLoginAt !== "Chưa đăng nhập"
                              ? ` • Cuối: ${stu.lastLoginAt}`
                              : " • Chưa đăng nhập"}
                          </p>
                        </td>

                        {/* Thời gian hoạt động */}
                        <td className="p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-slate-900 text-xs">
                              {formatDurationVi(stu.activeMinutes)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activityBadge.cls}`}>
                              {activityBadge.text}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${timePct}%` }}
                            />
                          </div>
                          {stu.lastActiveAt && (
                            <p className="text-[10px] text-slate-400 mt-1">Hoạt động gần nhất: {stu.lastActiveAt}</p>
                          )}
                        </td>

                        {/* Số đề & Số câu */}
                        <td className="p-3.5">
                          <div className="text-xs">
                            <span className="font-extrabold text-blue-700">{stu.attemptsCount} lượt đề</span>
                            {stu.uniqueExamsCount > 0 && (
                              <span className="text-slate-500"> ({stu.uniqueExamsCount} đề khác nhau)</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-700 mt-0.5">
                            Đã giải: <span className="font-bold text-slate-900">{stu.totalQuestionsCount} câu</span>
                            {stu.totalQuestionsCount > 0 && (
                              <span className="text-emerald-700 font-semibold">
                                {" "}
                                (đúng {stu.correctQuestionsCount} • {stu.accuracyRate}%)
                              </span>
                            )}
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
                            <div
                              className="h-full bg-blue-500 rounded-full transition-all"
                              style={{ width: `${qPct}%` }}
                            />
                          </div>
                        </td>

                        {/* Điểm cao nhất */}
                        <td className="p-3.5">
                          {stu.bestScore !== null ? (
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-extrabold ${getScoreBadgeClass(
                                  stu.bestScore,
                                  true
                                )}`}
                              >
                                <Trophy className="w-3.5 h-3.5" />
                                {stu.bestScore} điểm
                              </span>
                              {stu.bestAttempt && (
                                <p className="text-[11px] text-slate-500 mt-1 line-clamp-1" title={stu.bestAttempt.tenDe}>
                                  {stu.bestAttempt.tenDe}
                                </p>
                              )}
                              {stu.avgScore !== null && (
                                <p className="text-[10px] text-slate-400">TB: {stu.avgScore}đ</p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold">
                              Chưa thi
                            </span>
                          )}
                        </td>

                        {/* Điểm thi các lần */}
                        <td className="p-3.5">
                          {stu.matchedResults.length === 0 ? (
                            <span className="text-xs text-slate-400 italic">Chưa có lượt nộp bài nào</span>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex flex-wrap gap-1.5">
                                {stu.matchedResults.map((r, rIdx) => {
                                  const isStudentBest = Number(r.totalScore) === stu.bestScore;
                                  return (
                                    <button
                                      key={r.id || rIdx}
                                      type="button"
                                      onClick={() => setReviewingAttempt(r)}
                                      title={`${r.tenDe} • Nộp lúc ${r.submittedAt} (Bấm để xem bài làm)`}
                                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 hover:opacity-85 transition ${getScoreBadgeClass(
                                        r.totalScore,
                                        isStudentBest
                                      )}`}
                                    >
                                      {isStudentBest && <Crown className="w-3 h-3 shrink-0" />}
                                      <span className="max-w-[110px] truncate">{r.tenDe}:</span>
                                      <span>{r.totalScore}đ</span>
                                    </button>
                                  );
                                })}
                              </div>
                              <button
                                type="button"
                                onClick={() => setExpandedStudentId(isExpanded ? null : stu.id)}
                                className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" /> Thu gọn chi tiết các lần thi
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" /> Xem bảng {stu.matchedResults.length} lần thi
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* Hàng mở rộng hiển thị từng lần thi của tài khoản này */}
                      {isExpanded && stu.matchedResults.length > 0 && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={6} className="px-6 py-4">
                            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                              <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-800">
                                  Lịch sử {stu.matchedResults.length} lần thi của {stu.fullName} (@{stu.username})
                                </span>
                                <span className="text-xs text-slate-500">
                                  Điểm cao nhất: <strong className="text-emerald-700">{stu.bestScore}đ</strong> • Điểm TB:{" "}
                                  <strong>{stu.avgScore}đ</strong>
                                </span>
                              </div>
                              <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                  <tr>
                                    <th className="p-2.5">Lần</th>
                                    <th className="p-2.5">Tên đề thi</th>
                                    <th className="p-2.5">Điểm Phần I / II / III</th>
                                    <th className="p-2.5">Số câu đúng</th>
                                    <th className="p-2.5">Tổng điểm</th>
                                    <th className="p-2.5">Thời gian nộp</th>
                                    <th className="p-2.5 text-right">Bài làm</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {stu.matchedResults.map((att, aIdx) => (
                                    <tr key={att.id || aIdx} className="hover:bg-slate-50">
                                      <td className="p-2.5 font-bold text-slate-500">#{aIdx + 1}</td>
                                      <td className="p-2.5 font-semibold text-slate-900">{att.tenDe}</td>
                                      <td className="p-2.5 text-slate-600">
                                        {att.scoreP1}đ / {att.scoreP2}đ / {att.scoreP3}đ
                                      </td>
                                      <td className="p-2.5 text-slate-700">
                                        {att.correctCount} /{" "}
                                        {att.totalQuestions || (att.correctCount || 0) + (att.wrongCount || 0)} câu
                                      </td>
                                      <td className="p-2.5">
                                        <span
                                          className={`px-2 py-0.5 rounded font-extrabold border ${getScoreBadgeClass(
                                            att.totalScore,
                                            Number(att.totalScore) === stu.bestScore
                                          )}`}
                                        >
                                          {att.totalScore} điểm
                                        </span>
                                      </td>
                                      <td className="p-2.5 text-slate-500">{att.submittedAt}</td>
                                      <td className="p-2.5 text-right">
                                        <button
                                          type="button"
                                          onClick={() => setReviewingAttempt(att)}
                                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold inline-flex items-center gap-1"
                                        >
                                          <Eye className="w-3.5 h-3.5" /> Xem bài
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. BẢNG NHẬT KÝ TẤT CẢ CÁC LƯỢT NỘP BÀI */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900">Nhật ký tất cả các lượt nộp bài</h3>
            <p className="text-xs text-slate-500">Tổng số lượt nộp bài: {filteredAttemptsLog.length}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={logStudentFilter}
              onChange={(e) => setLogStudentFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">Tất cả học sinh</option>
              {studentAccounts.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.username})
                </option>
              ))}
            </select>
            <select
              value={logExamFilter}
              onChange={(e) => setLogExamFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">Tất cả đề thi</option>
              {(appState.exams || []).map((ex) => (
                <option key={ex.maDe} value={ex.maDe}>
                  {ex.tenDe}
                </option>
              ))}
            </select>
            <select
              value={logSortBy}
              onChange={(e) => setLogSortBy(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="newest">Sắp xếp: Mới nhất</option>
              <option value="highest">Sắp xếp: Điểm cao nhất</option>
            </select>
          </div>
        </div>

        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-xs">
            <tr>
              <th className="p-3.5">Học sinh</th>
              <th className="p-3.5">Đề thi</th>
              <th className="p-3.5">Phần I / II / III</th>
              <th className="p-3.5">Số câu đúng</th>
              <th className="p-3.5">Tổng điểm</th>
              <th className="p-3.5">Thời gian nộp</th>
              <th className="p-3.5 text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAttemptsLog.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400 text-xs">
                  Chưa có lượt nộp bài nào phù hợp.
                </td>
              </tr>
            ) : (
              filteredAttemptsLog.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="p-3.5 font-semibold text-slate-900">{r.studentName}</td>
                  <td className="p-3.5 text-slate-700">{r.tenDe}</td>
                  <td className="p-3.5 text-xs text-slate-600">
                    {r.scoreP1}đ / {r.scoreP2}đ / {r.scoreP3}đ
                  </td>
                  <td className="p-3.5 text-xs text-slate-700">
                    {r.correctCount}/{r.totalQuestions || (r.correctCount || 0) + (r.wrongCount || 0)} câu
                  </td>
                  <td className="p-3.5">
                    <span className={`px-3 py-1 rounded-full border font-extrabold text-xs ${getScoreBadgeClass(r.totalScore)}`}>
                      {r.totalScore} điểm
                    </span>
                  </td>
                  <td className="p-3.5 text-xs text-slate-500">{r.submittedAt}</td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setReviewingAttempt(r)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Xem bài
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 4. MODAL XEM CHI TIẾT BÀI LÀM TỪNG CÂU CỦA HỌC SINH */}
      {reviewingAttempt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-base">
                  Bài làm của {reviewingAttempt.studentName} — {reviewingAttempt.tenDe}
                </h4>
                <p className="text-xs text-slate-300 mt-0.5">
                  Tổng điểm: <strong className="text-emerald-400">{reviewingAttempt.totalScore} / 10</strong> (Phần I:{" "}
                  {reviewingAttempt.scoreP1}đ • Phần II: {reviewingAttempt.scoreP2}đ • Phần III:{" "}
                  {reviewingAttempt.scoreP3}đ) • Nộp lúc: {reviewingAttempt.submittedAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingAttempt(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {reviewingAttempt.aiFeedback && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-slate-700 whitespace-pre-line">
                  <p className="font-bold text-amber-900 mb-1">Nhận xét từ AI:</p>
                  {reviewingAttempt.aiFeedback}
                </div>
              )}

              {Array.isArray(reviewingAttempt.questionDetails) && reviewingAttempt.questionDetails.length > 0 ? (
                reviewingAttempt.questionDetails.map((item, idx) => {
                  const isPartialPart2 = item.part === 2 && item.earned > 0 && !item.isCorrect;
                  const tone = item.isCorrect
                    ? "bg-emerald-50/70 border-emerald-300"
                    : isPartialPart2
                    ? "bg-amber-50/60 border-amber-300"
                    : "bg-rose-50/60 border-rose-200";
                  return (
                    <div key={item.id || idx} className={`p-3 rounded-xl border text-xs space-y-1.5 ${tone}`}>
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>
                          Phần {item.part} - Câu {item.num}
                        </span>
                        <span className={item.earned > 0 ? "text-emerald-700" : "text-rose-700"}>
                          {item.earned > 0 ? `+${item.earned}đ` : "0đ"}
                        </span>
                      </div>

                      {item.part === 2 && typeof item.answer === "object" ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-slate-600">HS chọn:</span>
                            {["a", "b", "c", "d"].map((k) => {
                              const uVal = item.userAnswer ? item.userAnswer[k] : null;
                              const kVal = item.answer[k];
                              const uText = uVal === "True" ? "Đ" : uVal === "False" ? "S" : "Trống";
                              const ok = uVal !== null && uVal !== undefined && uVal === kVal;
                              return (
                                <span
                                  key={k}
                                  className={`px-2 py-0.5 rounded font-bold border ${
                                    ok
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                      : "bg-rose-100 text-rose-800 border-rose-300"
                                  }`}
                                >
                                  {k}:{uText} {ok ? "✓" : "✗"}
                                </span>
                              );
                            })}
                          </div>
                          <p className="text-slate-600">
                            Đáp án đúng:{" "}
                            <strong className="text-slate-900">
                              {["a", "b", "c", "d"]
                                .map((k) => `${k}:${item.answer[k] === "True" ? "Đ" : "S"}`)
                                .join(", ")}
                            </strong>
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3 text-slate-700">
                          <span>
                            HS chọn:{" "}
                            <strong
                              className={`px-2 py-0.5 rounded border ${
                                item.isCorrect
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                  : "bg-rose-100 text-rose-800 border-rose-300"
                              }`}
                            >
                              {item.userAnswer !== null && String(item.userAnswer).trim() !== ""
                                ? `${item.userAnswer} ${item.isCorrect ? "✓" : "✗"}`
                                : "Chưa trả lời ✗"}
                            </strong>
                          </span>
                          <span>
                            Đáp án đúng: <strong className="text-slate-900">{item.answer}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-slate-500 text-center py-4">
                  Lượt thi này không lưu chi tiết từng câu hỏi.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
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

  const [part3Bubbles, setPart3Bubbles] = useState({});
  const resolvedVideoId = extractYouTubeId(exam.videoId || exam.videoUrl || "");
  const part1Qs = exam.questions.filter((q) => q.part === 1);
  const part2Qs = exam.questions.filter((q) => q.part === 2);
  const part3Qs = exam.questions.filter((q) => q.part === 3);

  const getPart3Cols = (qId) => {
    const raw = studentAnswers[qId];
    if (!raw) return ["", "", "", ""];
    if (part3Bubbles[qId] && part3Bubbles[qId].join("") === raw) {
      return part3Bubbles[qId];
    }
    const chars = String(raw).slice(0, 4).split("");
    return [chars[0] || "", chars[1] || "", chars[2] || "", chars[3] || ""];
  };

  const togglePart3Bubble = (qId, colIdx, ch) => {
    const curCols = [...getPart3Cols(qId)];
    curCols[colIdx] = curCols[colIdx] === ch ? "" : ch;
    const joined = curCols.join("");
    setPart3Bubbles((prev) => ({ ...prev, [qId]: curCols }));
    setStudentAnswers((prev) => {
      const next = { ...prev };
      if (joined) next[qId] = joined;
      else delete next[qId];
      return next;
    });
  };

  const clearPart3Question = (qId) => {
    setPart3Bubbles((prev) => ({ ...prev, [qId]: ["", "", "", ""] }));
    setStudentAnswers((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
  };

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
            <div className="border-2 border-slate-400 rounded-xl overflow-hidden bg-white select-none">
              {/* PHẦN I - PHIẾU TÔ TRẮC NGHIỆM 4 PHƯƠNG ÁN */}
              {part1Qs.length > 0 && (
                <div>
                  <div className="bg-slate-200/90 border-b border-slate-400 px-3 py-1.5 flex items-center justify-between">
                    <h3 className="font-extrabold text-sm tracking-wide text-slate-900 uppercase">
                      PHẦN I
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-600">0,25đ / câu</span>
                  </div>
                  <div className="p-2.5">
                    <div className="border border-slate-400 bg-white px-3 py-2.5">
                      <div className="grid grid-cols-[2.25rem_repeat(4,minmax(0,1fr))] items-center text-center pb-1.5">
                        <span />
                        {["A", "B", "C", "D"].map((opt) => (
                          <span key={opt} className="text-xs font-bold text-slate-700">
                            {opt}
                          </span>
                        ))}
                      </div>
                      <div className="space-y-1.5">
                        {part1Qs.map((q) => (
                          <div
                            key={q.id}
                            className="grid grid-cols-[2.25rem_repeat(4,minmax(0,1fr))] items-center"
                          >
                            <span className="text-xs font-extrabold text-slate-900 text-right pr-2.5">
                              {q.num}
                            </span>
                            {["A", "B", "C", "D"].map((opt) => {
                              const isSelected = studentAnswers[q.id] === opt;
                              return (
                                <div key={opt} className="flex justify-center">
                                  <button
                                    type="button"
                                    aria-label={`Câu ${q.num} - Phương án ${opt}`}
                                    onClick={() =>
                                      setStudentAnswers((prev) => {
                                        const next = { ...prev };
                                        if (next[q.id] === opt) delete next[q.id];
                                        else next[q.id] = opt;
                                        return next;
                                      })
                                    }
                                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-[1.5px] transition-all flex items-center justify-center ${
                                      isSelected
                                        ? "bg-slate-900 border-slate-900 shadow-inner scale-105"
                                        : "bg-white border-slate-500 hover:border-slate-900 hover:bg-slate-100"
                                    }`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PHẦN II - PHIẾU TÔ TRẮC NGHIỆM ĐÚNG / SAI */}
              {part2Qs.length > 0 && (
                <div>
                  <div className="bg-slate-200/90 border-y border-slate-400 px-3 py-1.5 flex items-center justify-between">
                    <h3 className="font-extrabold text-sm tracking-wide text-slate-900 uppercase">
                      PHẦN II
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-600">Tối đa 1,0đ / câu</span>
                  </div>
                  <div className="p-2.5">
                    <div className="border border-slate-400 bg-white grid grid-cols-2">
                      {part2Qs.map((q, idx) => {
                        const cur = studentAnswers[q.id] || {};
                        const isLeftCol = idx % 2 === 0;
                        const isLastRow = idx >= part2Qs.length - (part2Qs.length % 2 === 0 ? 2 : 1);
                        return (
                          <div
                            key={q.id}
                            className={`px-2.5 py-2.5 ${isLeftCol ? "border-r border-slate-400" : ""} ${
                              !isLastRow ? "border-b border-slate-400" : ""
                            }`}
                          >
                            <p className="text-xs font-extrabold text-slate-900 text-center mb-1">
                              Câu {q.num}
                            </p>
                            <div className="grid grid-cols-[1.65rem_1fr_1fr] items-center text-center text-[11px] font-bold text-slate-800 pb-1">
                              <span />
                              <span>Đúng</span>
                              <span>Sai</span>
                            </div>
                            <div className="space-y-1.5">
                              {["a", "b", "c", "d"].map((sub) => (
                                <div
                                  key={sub}
                                  className="grid grid-cols-[1.65rem_1fr_1fr] items-center"
                                >
                                  <span className="text-xs font-bold text-slate-900 text-right pr-1.5">
                                    {sub})
                                  </span>
                                  <div className="flex justify-center">
                                    <button
                                      type="button"
                                      aria-label={`Câu ${q.num} ý ${sub} Đúng`}
                                      onClick={() =>
                                        setStudentAnswers((prev) => {
                                          const prevQ = prev[q.id] || {};
                                          const nextQ = { ...prevQ };
                                          if (nextQ[sub] === "True") delete nextQ[sub];
                                          else nextQ[sub] = "True";
                                          return { ...prev, [q.id]: nextQ };
                                        })
                                      }
                                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-[1.5px] transition-all ${
                                        cur[sub] === "True"
                                          ? "bg-slate-900 border-slate-900 shadow-inner scale-105"
                                          : "bg-white border-slate-500 hover:border-slate-900 hover:bg-slate-100"
                                      }`}
                                    />
                                  </div>
                                  <div className="flex justify-center">
                                    <button
                                      type="button"
                                      aria-label={`Câu ${q.num} ý ${sub} Sai`}
                                      onClick={() =>
                                        setStudentAnswers((prev) => {
                                          const prevQ = prev[q.id] || {};
                                          const nextQ = { ...prevQ };
                                          if (nextQ[sub] === "False") delete nextQ[sub];
                                          else nextQ[sub] = "False";
                                          return { ...prev, [q.id]: nextQ };
                                        })
                                      }
                                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-[1.5px] transition-all ${
                                        cur[sub] === "False"
                                          ? "bg-slate-900 border-slate-900 shadow-inner scale-105"
                                          : "bg-white border-slate-500 hover:border-slate-900 hover:bg-slate-100"
                                      }`}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* PHẦN III - PHIẾU TÔ TRẢ LỜI NGẮN (4 CỘT) */}
              {part3Qs.length > 0 && (
                <div>
                  <div className="bg-slate-200/90 border-y border-slate-400 px-3 py-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <h3 className="font-extrabold text-sm tracking-wide text-slate-900 uppercase">
                        PHẦN III
                      </h3>
                      <span className="inline-block w-3 h-3 bg-slate-900" aria-hidden="true" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">0,5đ / câu</span>
                  </div>
                  <div className="p-2.5">
                    <div className="border border-slate-400 bg-white grid grid-cols-2">
                      {part3Qs.map((q, idx) => {
                        const cols = getPart3Cols(q.id);
                        const hasAny = cols.some((c) => c !== "");
                        const isLeftCol = idx % 2 === 0;
                        const isLastRow = idx >= part3Qs.length - (part3Qs.length % 2 === 0 ? 2 : 1);
                        const part3Rows = [
                          { label: "-", allowedCols: [true, false, false, false] },
                          { label: ",", allowedCols: [false, true, true, false] },
                          ...["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => ({
                            label: d,
                            allowedCols: [true, true, true, true]
                          }))
                        ];

                        return (
                          <div
                            key={q.id}
                            className={`px-2 py-2.5 ${isLeftCol ? "border-r border-slate-400" : ""} ${
                              !isLastRow ? "border-b border-slate-400" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between px-1 mb-1">
                              <span className="text-xs font-extrabold text-slate-900">
                                Câu {q.num}
                              </span>
                              {hasAny && (
                                <button
                                  type="button"
                                  onClick={() => clearPart3Question(q.id)}
                                  className="text-[10px] font-bold text-rose-600 hover:underline"
                                >
                                  Xóa
                                </button>
                              )}
                            </div>

                            {/* 4 ô hiển thị ký tự đã tô tương ứng 4 cột */}
                            <div className="grid grid-cols-[1.1rem_repeat(4,minmax(0,1fr))] gap-1 items-center mb-1.5">
                              <span />
                              {[0, 1, 2, 3].map((colIdx) => (
                                <div
                                  key={colIdx}
                                  className="h-6 border border-slate-400 bg-slate-50 rounded text-center text-xs font-extrabold text-slate-900 flex items-center justify-center"
                                >
                                  {cols[colIdx]}
                                </div>
                              ))}
                            </div>

                            {/* Lưới tô 12 hàng x 4 cột chuẩn phiếu OMR */}
                            <div className="space-y-1">
                              {part3Rows.map((row) => (
                                <div
                                  key={row.label}
                                  className="grid grid-cols-[1.1rem_repeat(4,minmax(0,1fr))] gap-1 items-center"
                                >
                                  <span className="text-[11px] font-extrabold text-slate-900 text-right pr-1 leading-none">
                                    {row.label}
                                  </span>
                                  {[0, 1, 2, 3].map((colIdx) => {
                                    if (!row.allowedCols[colIdx]) {
                                      return <span key={colIdx} className="w-5 h-5 sm:w-6 sm:h-6 mx-auto" />;
                                    }
                                    const isSelected = cols[colIdx] === row.label;
                                    return (
                                      <div key={colIdx} className="flex justify-center">
                                        <button
                                          type="button"
                                          aria-label={`Câu ${q.num} cột ${colIdx + 1} ký tự ${row.label}`}
                                          onClick={() => togglePart3Bubble(q.id, colIdx, row.label)}
                                          className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-[1.5px] transition-all ${
                                            isSelected
                                              ? "bg-slate-900 border-slate-900 shadow-inner scale-105"
                                              : "bg-white border-slate-500 hover:border-slate-900 hover:bg-slate-100"
                                          }`}
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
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
