import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Key,
  LayoutDashboard,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
  AlertCircle,
  ChevronRight,
  Award,
  BarChart3,
  FolderOpen,
  Edit3,
  Eye,
  CloudUpload,
  Bot,
  Download,
  ExternalLink,
  UserPlus,
  Lock,
  Unlock,
  ArrowLeft
} from 'lucide-react';
import {
  loadAppState,
  saveAppState,
  resetAppState,
  syncWithGoogleSheets,
  uploadExamFilesToGoogleDrive,
  updateExamFilesInGoogleDrive,
  uploadTopicFileToGoogleDrive,
  extractAnswerKeyWithGemini,
  generateAiStudentFeedback,
  createDefault22Questions
} from './services/storageService';
import OpticalAnswerSheet from './components/OpticalAnswerSheet';

/**
 * Chuẩn hóa chuỗi đáp án số Phần III để chấm điểm công bằng (VD: "0,5" === "0.5", " 15 " === "15")
 */
function normalizeShortAnswer(val) {
  const s = String(val ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\./g, ',');
  if (!s) return '';
  const num = Number(s.replace(',', '.'));
  if (!Number.isNaN(num) && s !== '-' && s !== ',') {
    return String(num);
  }
  return s.toLowerCase();
}

/**
 * Chuyển link Google Drive bất kỳ sang link /preview để nhúng iframe
 */
function toDrivePreviewUrl(url) {
  if (!url) return '';
  const match = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url;
}

/**
 * Trích xuất YouTube Video ID từ URL hoặc ID thô
 */
function extractYoutubeId(input) {
  if (!input) return '';
  const str = String(input).trim();
  const reg =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const m = str.match(reg);
  if (m && m[1]) return m[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
  return '';
}

function formatNowVi() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${d.getDate()}/${
    d.getMonth() + 1
  }/${d.getFullYear()}`;
}

export default function App() {
  const [appState, setAppState] = useState(() => loadAppState());
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = sessionStorage.getItem('toan_thcs_current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Trạng thái đăng nhập
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Trạng thái đồng bộ & thông báo
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState(null);

  // Điều hướng giao diện
  const [activeTab, setActiveTab] = useState('exams'); // 'exams' | 'topics' | 'history' | 'admin_exams' | 'admin_topics' | 'admin_students' | 'admin_results' | 'admin_settings'

  // Trạng thái làm bài thi
  const [takingExam, setTakingExam] = useState(null);
  const [studentAnswers, setStudentAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examStartedAt, setExamStartedAt] = useState(null);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);

  // Trạng thái xem kết quả & video chữa từng câu
  const [viewingResult, setViewingResult] = useState(null);
  const [videoModal, setVideoModal] = useState(null); // { videoId, startSec, title }
  const [docPreviewModal, setDocPreviewModal] = useState(null); // { url, title }

  // Form tạo/sửa đề thi (Admin)
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamTopic, setNewExamTopic] = useState('Tổng hợp Ôn thi vào 10');
  const [newExamDuration, setNewExamDuration] = useState(90);
  const [newExamYoutube, setNewExamYoutube] = useState('');
  const [newExamTimestamps, setNewExamTimestamps] = useState('');
  const [newExamFile, setNewExamFile] = useState(null);
  const [newAnswerFile, setNewAnswerFile] = useState(null);
  const [isCreatingExam, setIsCreatingExam] = useState(false);
  const [editingExam, setEditingExam] = useState(null); // chỉnh sửa đáp án chuẩn của đề

  // Form chuyên đề (Admin)
  const [topicTitle, setTopicTitle] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [topicYoutube, setTopicYoutube] = useState('');
  const [topicFile, setTopicFile] = useState(null);
  const [isSavingTopic, setIsSavingTopic] = useState(false);

  // Form thêm học sinh (Admin)
  const [newStuName, setNewStuName] = useState('');
  const [newStuUser, setNewStuUser] = useState('');
  const [newStuPass, setNewStuPass] = useState('');
  const [newStuClass, setNewStuClass] = useState('9A4');
  const [studentSearch, setStudentSearch] = useState('');
  const [bulkStudentText, setBulkStudentText] = useState('');

  // Lọc bảng điểm
  const [resultExamFilter, setResultExamFilter] = useState('ALL');
  const [resultClassFilter, setResultClassFilter] = useState('ALL');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  };

  // Tự động đồng bộ dữ liệu từ Google Sheets khi mở ứng dụng
  useEffect(() => {
    let mounted = true;
    (async () => {
      setIsSyncing(true);
      try {
        const fresh = await syncWithGoogleSheets(appState.settings.gasApiUrl, appState, false);
        if (mounted && fresh) {
          setAppState(fresh);
        }
      } catch (err) {
        console.warn('Đồng bộ nền chưa thành công, dùng dữ liệu cục bộ:', err);
      } finally {
        if (mounted) setIsSyncing(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Đếm ngược thời gian làm bài
  useEffect(() => {
    if (!takingExam) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFinishExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [takingExam, studentAnswers]);

  // Lưu nháp bài làm vào localStorage để chống mất bài khi F5
  useEffect(() => {
    if (takingExam && currentUser) {
      try {
        localStorage.setItem(
          `draft_${currentUser.id}_${takingExam.id}`,
          JSON.stringify(studentAnswers)
        );
      } catch {
        // ignore
      }
    }
  }, [takingExam, currentUser, studentAnswers]);

  const persistAndSyncState = async (nextState, successMsg = '') => {
    setAppState(nextState);
    saveAppState(nextState);
    try {
      await syncWithGoogleSheets(nextState.settings.gasApiUrl, nextState, true);
      if (successMsg) showToast(successMsg, 'success');
    } catch (err) {
      if (successMsg) {
        showToast(`${successMsg} (Đã lưu cục bộ, chờ đồng bộ Sheets)`, 'warning');
      }
    }
  };

  // Đăng nhập
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    const u = loginUsername.trim().toLowerCase();
    const p = loginPassword.trim();
    if (!u || !p) {
      setLoginError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    const found = appState.users.find(
      (acc) => acc.username.toLowerCase() === u && String(acc.password) === p
    );
    if (!found) {
      setLoginError('Tên đăng nhập hoặc mật khẩu không chính xác.');
      return;
    }
    if (found.status && found.status !== 'Hoạt động') {
      setLoginError('Tài khoản này đang bị tạm khóa. Vui lòng liên hệ giáo viên.');
      return;
    }

    const updatedUser = {
      ...found,
      lastLoginAt: formatNowVi(),
      loginCount: Number(found.loginCount || 0) + 1
    };
    const nextUsers = appState.users.map((item) => (item.id === found.id ? updatedUser : item));
    const nextState = { ...appState, users: nextUsers };

    setCurrentUser(updatedUser);
    sessionStorage.setItem('toan_thcs_current_user', JSON.stringify(updatedUser));
    setActiveTab(updatedUser.role === 'ADMIN' ? 'admin_exams' : 'exams');
    await persistAndSyncState(nextState);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setTakingExam(null);
    setViewingResult(null);
    sessionStorage.removeItem('toan_thcs_current_user');
  };

  // Bắt đầu làm đề
  const handleStartExam = (exam) => {
    let savedDraft = {};
    try {
      const raw = localStorage.getItem(`draft_${currentUser.id}_${exam.id}`);
      if (raw) savedDraft = JSON.parse(raw);
    } catch {
      savedDraft = {};
    }
    setTakingExam(exam);
    setViewingResult(null);
    setStudentAnswers(savedDraft || {});
    setSecondsLeft((Number(exam.durationMinutes) || 90) * 60);
    setExamStartedAt(Date.now());
  };

  // Chấm điểm & nộp bài
  const handleFinishExam = async (isAutoTimeout = false) => {
    if (!takingExam || isSubmittingExam) return;
    setIsSubmittingExam(true);

    try {
      const questions =
        Array.isArray(takingExam.questions) && takingExam.questions.length > 0
          ? takingExam.questions
          : createDefault22Questions();

      let scoreP1 = 0;
      let scoreP2 = 0;
      let scoreP3 = 0;
      let correctCount = 0;
      let wrongCount = 0;

      const questionDetails = questions.map((q) => {
        const userAns = studentAnswers[q.id];
        if (q.part === 1) {
          const u = String(userAns || '').trim().toUpperCase();
          const corr = String(q.answer || '').trim().toUpperCase();
          const isRight = u !== '' && u === corr;
          const earned = isRight ? 0.25 : 0;
          scoreP1 += earned;
          if (isRight) correctCount++;
          else wrongCount++;
          return {
            id: q.id,
            part: 1,
            num: q.num,
            topic: q.topic || '',
            answer: corr,
            timestampSec: Number(q.timestampSec || 0),
            userAnswer: u,
            subRightCount: null,
            isCorrect: isRight,
            earned
          };
        }

        if (q.part === 2) {
          const uObj = typeof userAns === 'object' && userAns !== null ? userAns : {};
          const cObj = typeof q.answer === 'object' && q.answer !== null ? q.answer : {};
          let subRight = 0;
          for (const sub of ['a', 'b', 'c', 'd']) {
            if (uObj[sub] && uObj[sub] === cObj[sub]) {
              subRight++;
            }
          }
          // Thang điểm Công văn 7991/BGDĐT-GDTrH
          const earnedMap = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
          const earned = earnedMap[subRight] ?? 0;
          scoreP2 += earned;
          const isRight = subRight === 4;
          if (isRight) correctCount++;
          else wrongCount++;
          return {
            id: q.id,
            part: 2,
            num: q.num,
            topic: q.topic || '',
            answer: cObj,
            timestampSec: Number(q.timestampSec || 0),
            userAnswer: uObj,
            subRightCount: subRight,
            isCorrect: isRight,
            earned
          };
        }

        // Phần III
        const uNorm = normalizeShortAnswer(userAns);
        const cNorm = normalizeShortAnswer(q.answer);
        const isRight = uNorm !== '' && uNorm === cNorm;
        const earned = isRight ? 0.5 : 0;
        scoreP3 += earned;
        if (isRight) correctCount++;
        else wrongCount++;
        return {
          id: q.id,
          part: 3,
          num: q.num,
          topic: q.topic || '',
          answer: String(q.answer ?? ''),
          timestampSec: Number(q.timestampSec || 0),
          userAnswer: String(userAns ?? ''),
          subRightCount: null,
          isCorrect: isRight,
          earned
        };
      });

      const round2 = (n) => Math.round(n * 100) / 100;
      scoreP1 = round2(scoreP1);
      scoreP2 = round2(scoreP2);
      scoreP3 = round2(scoreP3);
      const totalScore = round2(scoreP1 + scoreP2 + scoreP3);

      const elapsedMin = Math.max(
        1,
        Math.round((Date.now() - (examStartedAt || Date.now())) / 60000)
      );

      const aiFeedback = await generateAiStudentFeedback({
        geminiApiKey: appState.settings.geminiApiKey,
        studentName: currentUser.fullName,
        examTitle: takingExam.title,
        totalScore,
        questionDetails
      });

      const newResult = {
        id: `KQ_${Date.now()}`,
        studentId: currentUser.id,
        studentName: currentUser.fullName,
        studentClass: currentUser.studentClass || '9A4',
        maDe: takingExam.code || takingExam.id,
        tenDe: takingExam.title,
        youtubeVideoId: takingExam.youtubeVideoId || '',
        totalScore,
        scoreP1,
        scoreP2,
        scoreP3,
        correctCount,
        wrongCount,
        totalQuestions: questions.length,
        durationMinutes: elapsedMin,
        submittedAt: formatNowVi(),
        questionDetails,
        aiFeedback
      };

      // Cập nhật thống kê học sinh
      const nextUsers = appState.users.map((u) => {
        if (u.id !== currentUser.id) return u;
        const prevHigh = u.highestScore !== null && u.highestScore !== undefined ? Number(u.highestScore) : 0;
        return {
          ...u,
          examsTakenCount: Number(u.examsTakenCount || 0) + 1,
          activeMinutes: Number(u.activeMinutes || 0) + elapsedMin,
          highestScore: Math.max(prevHigh, totalScore)
        };
      });

      const nextState = {
        ...appState,
        users: nextUsers,
        results: [newResult, ...appState.results]
      };

      localStorage.removeItem(`draft_${currentUser.id}_${takingExam.id}`);
      setTakingExam(null);
      setViewingResult(newResult);
      await persistAndSyncState(
        nextState,
        isAutoTimeout
          ? `Hết giờ làm bài! Hệ thống đã tự động nộp bài (${totalScore}/10 điểm).`
          : `Nộp bài thành công! Điểm của em: ${totalScore}/10 điểm.`
      );
    } finally {
      setIsSubmittingExam(false);
    }
  };

  // ================= QUẢN TRỊ ĐỀ THI (ADMIN) =================
  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (!newExamTitle.trim()) {
      showToast('Vui lòng nhập tên đề thi.', 'error');
      return;
    }
    if (!newExamFile) {
      showToast('Vui lòng chọn file Đề thi (PDF).', 'error');
      return;
    }

    setIsCreatingExam(true);
    const examCode = `DE${Date.now()}`;
    try {
      // 1. Đẩy file Đề & Đáp án lên Google Drive
      const uploadRes = await uploadExamFilesToGoogleDrive({
        gasApiUrl: appState.settings.gasApiUrl,
        rootFolderId: appState.settings.driveRootFolderId,
        examCode,
        examTitle: newExamTitle.trim(),
        examFile: newExamFile,
        answerFile: newAnswerFile
      });

      // 2. Bóc tách đáp án bằng Gemini AI (nếu có file đáp án + API key)
      let extractedQuestions = createDefault22Questions();
      let answerMode = 'Thủ công (Mặc định)';
      if (newAnswerFile && appState.settings.geminiApiKey) {
        try {
          extractedQuestions = await extractAnswerKeyWithGemini({
            geminiApiKey: appState.settings.geminiApiKey,
            answerFile: newAnswerFile,
            timestampNotes: newExamTimestamps
          });
          answerMode = 'Tự động (Gemini AI)';
        } catch (aiErr) {
          showToast(`Đã tải file lên Drive nhưng AI đọc đáp án gặp lỗi: ${aiErr.message}`, 'warning');
        }
      }

      const newExam = {
        id: examCode,
        code: examCode,
        title: newExamTitle.trim(),
        topic: newExamTopic.trim() || 'Tổng hợp Ôn thi vào 10',
        totalQuestions: extractedQuestions.length,
        durationMinutes: Number(newExamDuration) || 90,
        examDriveUrl: toDrivePreviewUrl(uploadRes?.examFileUrl || ''),
        answerDriveUrl: toDrivePreviewUrl(uploadRes?.answerFileUrl || ''),
        driveFolderUrl: uploadRes?.folderUrl || '',
        youtubeVideoId: extractYoutubeId(newExamYoutube),
        answerMode,
        createdAt: formatNowVi(),
        status: 'Đã tạo xong',
        timestampNotes: newExamTimestamps,
        questions: extractedQuestions
      };

      const nextState = {
        ...appState,
        exams: [newExam, ...appState.exams]
      };

      await persistAndSyncState(nextState, 'Tạo đề thi & đồng bộ Drive + Sheets thành công!');
      setNewExamTitle('');
      setNewExamFile(null);
      setNewAnswerFile(null);
      setNewExamYoutube('');
      setNewExamTimestamps('');
    } catch (err) {
      showToast(`Lỗi tạo đề thi: ${err.message}`, 'error');
    } finally {
      setIsCreatingExam(false);
    }
  };

  const handleSaveEditedExam = async () => {
    if (!editingExam) return;
    const nextExams = appState.exams.map((ex) =>
      ex.id === editingExam.id
        ? {
            ...editingExam,
            youtubeVideoId: extractYoutubeId(editingExam.youtubeVideoId)
          }
        : ex
    );
    const nextState = { ...appState, exams: nextExams };
    setEditingExam(null);
    await persistAndSyncState(nextState, 'Đã lưu cập nhật đáp án chuẩn & thông tin đề thi!');
  };

  const handleDeleteExam = async (examId) => {
    if (!window.confirm('Thầy có chắc chắn muốn xóa đề thi này khỏi danh sách?')) return;
    const nextState = {
      ...appState,
      exams: appState.exams.filter((e) => e.id !== examId)
    };
    await persistAndSyncState(nextState, 'Đã xóa đề thi.');
  };

  // ================= QUẢN TRỊ CHUYÊN ĐỀ (ADMIN) =================
  const handleCreateTopic = async (e) => {
    e.preventDefault();
    if (!topicTitle.trim()) {
      showToast('Vui lòng nhập tên chuyên đề.', 'error');
      return;
    }
    setIsSavingTopic(true);
    const topicId = `CD${Date.now()}`;
    try {
      let driveFileUrl = '';
      let driveFolderUrl = '';
      let fileName = '';
      if (topicFile) {
        const up = await uploadTopicFileToGoogleDrive({
          gasApiUrl: appState.settings.gasApiUrl,
          rootFolderId: appState.settings.driveRootFolderId,
          topicId,
          topicTitle: topicTitle.trim(),
          topicFile
        });
        driveFileUrl = toDrivePreviewUrl(up?.fileUrl || '');
        driveFolderUrl = up?.folderUrl || '';
        fileName = topicFile.name;
      }

      const newTopic = {
        id: topicId,
        title: topicTitle.trim(),
        description: topicDesc.trim(),
        youtubeUrl: topicYoutube.trim(),
        driveFileUrl,
        driveFolderUrl,
        fileName,
        createdAt: new Date().toLocaleDateString('vi-VN'),
        status: 'Đang hiển thị'
      };

      const nextState = {
        ...appState,
        topics: [newTopic, ...appState.topics]
      };
      await persistAndSyncState(nextState, 'Đã thêm chuyên đề mới!');
      setTopicTitle('');
      setTopicDesc('');
      setTopicYoutube('');
      setTopicFile(null);
    } catch (err) {
      showToast(`Lỗi lưu chuyên đề: ${err.message}`, 'error');
    } finally {
      setIsSavingTopic(false);
    }
  };

  // ================= QUẢN TRỊ HỌC SINH (ADMIN) =================
  const handleAddSingleStudent = async (e) => {
    e.preventDefault();
    if (!newStuName.trim() || !newStuUser.trim() || !newStuPass.trim()) {
      showToast('Vui lòng nhập đủ Họ tên, Tên đăng nhập và Mật khẩu.', 'error');
      return;
    }
    if (
      appState.users.some(
        (u) => u.username.toLowerCase() === newStuUser.trim().toLowerCase()
      )
    ) {
      showToast('Tên đăng nhập đã tồn tại!', 'error');
      return;
    }

    const stu = {
      id: `STU_${Date.now()}`,
      username: newStuUser.trim().toLowerCase(),
      password: newStuPass.trim(),
      fullName: newStuName.trim(),
      role: 'STUDENT',
      studentClass: newStuClass.trim() || '9A4',
      school: appState.settings.schoolName || 'THCS Chấn Hưng',
      phone: '',
      email: '',
      status: 'Hoạt động',
      createdAt: formatNowVi(),
      lastLoginAt: '',
      examsTakenCount: 0,
      activeMinutes: 0,
      loginCount: 0,
      highestScore: null
    };

    const nextState = {
      ...appState,
      users: [...appState.users, stu]
    };
    await persistAndSyncState(nextState, `Đã thêm học sinh ${stu.fullName}!`);
    setNewStuName('');
    setNewStuUser('');
    setNewStuPass('');
  };

  const handleBulkAddStudents = async () => {
    const lines = bulkStudentText
      .split('
')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existingUsernames = new Set(appState.users.map((u) => u.username.toLowerCase()));
    const created = [];

    lines.forEach((line, idx) => {
      const parts = line.split(/[	,;]+/).map((p) => p.trim());
      const fullName = parts[0];
      if (!fullName) return;
      const slug = fullName
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const username = (parts[1] || slug || `hs${Date.now()}${idx}`).toLowerCase();
      if (existingUsernames.has(username)) return;
      existingUsernames.add(username);

      created.push({
        id: `STU_${Date.now() + idx}`,
        username,
        password: parts[2] || '123456',
        fullName,
        role: 'STUDENT',
        studentClass: parts[3] || newStuClass || '9A4',
        school: appState.settings.schoolName || 'THCS Chấn Hưng',
        phone: '',
        email: '',
        status: 'Hoạt động',
        createdAt: formatNowVi(),
        lastLoginAt: '',
        examsTakenCount: 0,
        activeMinutes: 0,
        loginCount: 0,
        highestScore: null
      });
    });

    if (created.length === 0) {
      showToast('Không có tài khoản mới nào hợp lệ hoặc tất cả đã trùng tên đăng nhập.', 'warning');
      return;
    }

    const nextState = {
      ...appState,
      users: [...appState.users, ...created]
    };
    setBulkStudentText('');
    await persistAndSyncState(nextState, `Đã tạo nhanh ${created.length} tài khoản học sinh!`);
  };

  const toggleUserStatus = async (userId) => {
    const nextUsers = appState.users.map((u) =>
      u.id === userId
        ? { ...u, status: u.status === 'Hoạt động' ? 'Tạm khóa' : 'Hoạt động' }
        : u
    );
    await persistAndSyncState({ ...appState, users: nextUsers }, 'Đã cập nhật trạng thái tài khoản.');
  };

  // ================= XUẤT BẢNG ĐIỂM CSV =================
  const exportResultsCsv = (rows) => {
    const headers = [
      'STT',
      'Họ và tên',
      'Lớp',
      'Tên đề thi',
      'Điểm Phần I',
      'Điểm Phần II',
      'Điểm Phần III',
      'Tổng điểm',
      'Số câu đúng',
      'Thời gian (phút)',
      'Thời điểm nộp'
    ];
    const csvLines = [
      '﻿' + headers.join(','),
      ...rows.map((r, i) =>
        [
          i + 1,
          `"${r.studentName}"`,
          `"${r.studentClass || ''}"`,
          `"${r.tenDe}"`,
          r.scoreP1,
          r.scoreP2,
          r.scoreP3,
          r.totalScore,
          `${r.correctCount}/${r.totalQuestions || 22}`,
          r.durationMinutes,
          `"${r.submittedAt}"`
        ].join(',')
      )
    ];
    const blob = new Blob([csvLines.join('
')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bang_Diem_On_Thi_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ================= MÀN HÌNH ĐĂNG NHẬP =================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/10">
          <div className="bg-indigo-600 px-6 py-7 text-white text-center relative">
            <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center mx-auto mb-3 shadow-inner">
              <GraduationCap className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight">
              {appState.settings.appTitle}
            </h1>
            <p className="text-xs text-indigo-100 mt-1">
              {appState.settings.schoolName} • Hệ thống luyện thi chuẩn GDPT 2018
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-6 sm:p-7 space-y-4">
            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                Tên đăng nhập
              </label>
              <input
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Nhập tên đăng nhập..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                Mật khẩu
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition-all"
            >
              Đăng nhập vào hệ thống
            </button>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span>Phiếu tô OMR & Chấm điểm AI</span>
              <span>{isSyncing ? 'Đang đồng bộ dữ liệu...' : 'Sẵn sàng'}</span>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'ADMIN';

  // ================= GIAO DIỆN PHÒNG THI TRỰC TUYẾN (SPLIT-SCREEN PDF + PHIẾU TÔ OMR) =================
  if (takingExam) {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    const isLowTime = secondsLeft <= 300;
    const examQuestions =
      Array.isArray(takingExam.questions) && takingExam.questions.length > 0
        ? takingExam.questions
        : createDefault22Questions();

    return (
      <div className="h-screen flex flex-col bg-slate-100 overflow-hidden">
        {/* Topbar Phòng thi */}
        <header className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-3 shrink-0 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Em muốn tạm thoát khỏi phòng thi? Bài làm nháp vẫn được lưu trên máy.'
                  )
                ) {
                  setTakingExam(null);
                }
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Thoát phòng thi"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="truncate">
              <h1 className="font-bold text-sm sm:text-base truncate">{takingExam.title}</h1>
              <p className="text-[11px] text-slate-400 truncate">
                Thí sinh: <strong className="text-white">{currentUser.fullName}</strong> • Lớp:{' '}
                {currentUser.studentClass}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono font-extrabold text-sm ${
                isLowTime
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-slate-800 text-amber-400 border border-slate-700'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            </div>
          </div>
        </header>

        {/* Split-screen: Đề thi PDF (trái) & Phiếu tô trắc nghiệm OMR (phải) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Cột trái: Đề thi PDF */}
          <div className="lg:col-span-6 xl:col-span-7 h-[44vh] lg:h-full bg-slate-800 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-300">
            <div className="bg-slate-700 text-slate-200 px-3 py-1.5 text-xs flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                Đề thi gốc (PDF)
              </span>
              {takingExam.examDriveUrl && (
                <a
                  href={takingExam.examDriveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-300 hover:text-white underline"
                >
                  <span>Mở tab lớn</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            {takingExam.examDriveUrl ? (
              <iframe
                src={toDrivePreviewUrl(takingExam.examDriveUrl)}
                title={takingExam.title}
                className="w-full flex-1 border-0 bg-white"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm p-6 text-center">
                Đề thi này chưa đính kèm tệp PDF. Em hãy làm theo đề giấy của thầy và tô đáp án vào phiếu bên phải.
              </div>
            )}
          </div>

          {/* Cột phải: Phiếu tô trắc nghiệm OMR */}
          <div className="lg:col-span-6 xl:col-span-5 h-[56vh] lg:h-full overflow-hidden">
            <OpticalAnswerSheet
              questions={examQuestions}
              answers={studentAnswers}
              onChangeAnswer={(qId, val) =>
                setStudentAnswers((prev) => ({
                  ...prev,
                  [qId]: val
                }))
              }
              onSubmitExam={() => handleFinishExam(false)}
              disabled={isSubmittingExam}
            />
          </div>
        </div>
      </div>
    );
  }

  // ================= GIAO DIỆN CHÍNH SAU ĐĂNG NHẬP =================
  const myResults = appState.results.filter((r) => r.studentId === currentUser.id);
  const studentUsers = appState.users.filter((u) => u.role === 'STUDENT');
  const filteredStudents = studentUsers.filter(
    (s) =>
      s.fullName.toLowerCase().includes(studentSearch.toLowerCase()) ||
      s.username.toLowerCase().includes(studentSearch.toLowerCase()) ||
      (s.studentClass || '').toLowerCase().includes(studentSearch.toLowerCase())
  );

  const filteredResults = appState.results.filter((r) => {
    if (resultExamFilter !== 'ALL' && r.maDe !== resultExamFilter) return false;
    if (resultClassFilter !== 'ALL' && r.studentClass !== resultClassFilter) return false;
    return true;
  });

  const uniqueClasses = [...new Set(studentUsers.map((s) => s.studentClass).filter(Boolean))];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Toast thông báo */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl text-sm font-semibold text-white flex items-center gap-2.5 ${
            toast.type === 'error'
              ? 'bg-rose-600'
              : toast.type === 'warning'
              ? 'bg-amber-600'
              : 'bg-emerald-600'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Navbar chính */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-extrabold text-base sm:text-lg text-slate-900 leading-tight">
                {appState.settings.appTitle}
              </h1>
              <p className="text-xs text-slate-500">{appState.settings.schoolName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isSyncing}
              onClick={async () => {
                setIsSyncing(true);
                try {
                  const fresh = await syncWithGoogleSheets(
                    appState.settings.gasApiUrl,
                    appState,
                    false
                  );
                  setAppState(fresh);
                  showToast('Đã đồng bộ dữ liệu mới nhất từ Google Sheets!');
                } catch (err) {
                  showToast(`Lỗi đồng bộ: ${err.message}`, 'error');
                } finally {
                  setIsSyncing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              title="Đồng bộ dữ liệu từ Google Sheets"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-600' : ''}`} />
              <span className="hidden sm:inline">Đồng bộ</span>
            </button>

            <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-xs">
              <span className="font-bold text-indigo-900">{currentUser.fullName}</span>
              <span className="text-indigo-600 ml-1.5">
                ({isAdmin ? 'Giáo viên' : `Lớp ${currentUser.studentClass}`})
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thanh menu tabs */}
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1.5 overflow-x-auto pb-2 pt-1">
          {!isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('exams');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                  activeTab === 'exams'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Phòng Luyện Đề ({appState.exams.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('topics');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                  activeTab === 'topics'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Học Chuyên Đề ({appState.topics.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                  activeTab === 'history'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Trophy className="w-4 h-4" />
                <span>Lịch Sử & Điểm Của Em ({myResults.length})</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin_exams');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'admin_exams'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Quản lý Đề thi</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin_topics');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'admin_topics'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Quản lý Chuyên đề</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin_students');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'admin_students'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Tài khoản Học sinh ({studentUsers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin_results');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'admin_results'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Bảng điểm & Thống kê ({appState.results.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('exams');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'exams'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>Thi thử giao diện HS</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admin_settings');
                  setViewingResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'admin_settings'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Cấu hình</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Nội dung chính */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {/* ================= CHI TIẾT BÀI THI VỪA NỘP / XEM LẠI ================= */}
        {viewingResult ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setViewingResult(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-bold text-slate-700"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại</span>
              </button>
              <span className="text-xs text-slate-500">Nộp lúc: {viewingResult.submittedAt}</span>
            </div>

            {/* Thẻ tổng điểm */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                    Kết quả bài làm
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-2">
                    {viewingResult.tenDe}
                  </h2>
                  <p className="text-sm text-slate-500">
                    Học sinh: <strong>{viewingResult.studentName}</strong> • Lớp{' '}
                    {viewingResult.studentClass} • Thời gian làm: {viewingResult.durationMinutes}{' '}
                    phút
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-indigo-50 px-5 py-3.5 rounded-2xl border border-indigo-100">
                  <div className="text-center">
                    <div className="text-xs font-bold uppercase text-indigo-600">Tổng điểm</div>
                    <div className="text-3xl font-black text-indigo-700">
                      {viewingResult.totalScore}
                      <span className="text-base font-bold text-indigo-400">/10</span>
                    </div>
                  </div>
                  <div className="h-10 w-px bg-indigo-200" />
                  <div className="text-xs space-y-1 text-slate-700">
                    <div>
                      Phần I: <strong>{viewingResult.scoreP1} đ</strong>
                    </div>
                    <div>
                      Phần II: <strong>{viewingResult.scoreP2} đ</strong>
                    </div>
                    <div>
                      Phần III: <strong>{viewingResult.scoreP3} đ</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Nhận xét của Thầy / AI */}
              {viewingResult.aiFeedback && (
                <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <Bot className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-950 leading-relaxed">
                    <div className="font-bold text-amber-900 mb-0.5">Nhận xét & Gợi ý ôn tập:</div>
                    {viewingResult.aiFeedback}
                  </div>
                </div>
              )}
            </div>

            {/* Bảng chi tiết từng câu + Nút Video chữa câu sai */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
                Đối chiếu đáp án chi tiết từng câu
              </div>
              <div className="divide-y divide-slate-100">
                {(viewingResult.questionDetails || []).map((q) => {
                  const userDisp =
                    typeof q.userAnswer === 'object'
                      ? ['a', 'b', 'c', 'd']
                          .map((k) => `${k}:${q.userAnswer?.[k] === 'True' ? 'Đ' : q.userAnswer?.[k] === 'False' ? 'S' : '—'}`)
                          .join(' | ')
                      : q.userAnswer || '(Bỏ trống)';
                  const corrDisp =
                    typeof q.answer === 'object'
                      ? ['a', 'b', 'c', 'd']
                          .map((k) => `${k}:${q.answer?.[k] === 'True' ? 'Đ' : 'S'}`)
                          .join(' | ')
                      : q.answer;

                  return (
                    <div
                      key={q.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        q.isCorrect ? 'bg-white' : 'bg-rose-50/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              q.isCorrect
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            Phần {q.part} - Câu {q.num}
                          </span>
                          <span className="text-xs font-semibold text-slate-500">{q.topic}</span>
                          <span className="text-xs font-bold text-indigo-600">
                            (+{q.earned} đ)
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm text-slate-700 flex flex-wrap gap-x-5 gap-y-1">
                          <span>
                            Bài làm của em:{' '}
                            <strong
                              className={q.isCorrect ? 'text-emerald-700' : 'text-rose-600'}
                            >
                              {userDisp}
                            </strong>
                          </span>
                          <span>
                            Đáp án chuẩn: <strong className="text-slate-900">{corrDisp}</strong>
                          </span>
                        </div>
                      </div>

                      {viewingResult.youtubeVideoId && (
                        <button
                          type="button"
                          onClick={() =>
                            setVideoModal({
                              videoId: viewingResult.youtubeVideoId,
                              startSec: Number(q.timestampSec || 0),
                              title: `Chữa Phần ${q.part} - Câu ${q.num} (${q.topic})`
                            })
                          }
                          className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shrink-0"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Video chữa câu này</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* ================= TAB 1: PHÒNG LUYỆN ĐỀ (HỌC SINH) ================= */}
            {activeTab === 'exams' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Danh sách Đề luyện tập trực tuyến
                    </h2>
                    <p className="text-xs text-slate-500">
                      Chọn đề thi để mở phòng thi trực tuyến với phiếu tô trắc nghiệm OMR chuẩn GDPT 2018
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {appState.exams.map((exam) => {
                    const prevAttempts = myResults.filter((r) => r.maDe === exam.code);
                    const best =
                      prevAttempts.length > 0
                        ? Math.max(...prevAttempts.map((a) => Number(a.totalScore || 0)))
                        : null;

                    return (
                      <div
                        key={exam.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                              {exam.topic}
                            </span>
                            {best !== null && (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                                Cao nhất: {best}đ
                              </span>
                            )}
                          </div>
                          <h3 className="font-bold text-base text-slate-900 mb-2">{exam.title}</h3>
                          <div className="flex items-center gap-4 text-xs text-slate-500 mb-4">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {exam.durationMinutes} phút
                            </span>
                            <span className="flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-slate-400" />
                              {exam.totalQuestions} câu
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleStartExam(exam)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Vào làm bài (Phiếu OMR)</span>
                          </button>
                          {exam.answerDriveUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setDocPreviewModal({
                                  url: exam.answerDriveUrl,
                                  title: `Đáp án chi tiết - ${exam.title}`
                                })
                              }
                              title="Xem file lời giải chi tiết"
                              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================= TAB 2: HỌC CHUYÊN ĐỀ ================= */}
            {activeTab === 'topics' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {appState.topics.map((t) => {
                  const ytId = extractYoutubeId(t.youtubeUrl);
                  return (
                    <div
                      key={t.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
                    >
                      <div>
                        <span className="text-[11px] font-bold text-indigo-600 uppercase">
                          Chuyên đề ôn tập • {t.createdAt}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 mt-1">{t.title}</h3>
                        {t.description && (
                          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                            {t.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                        {t.driveFileUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setDocPreviewModal({
                                url: t.driveFileUrl,
                                title: t.title
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Xem tài liệu PDF</span>
                          </button>
                        )}
                        {ytId && (
                          <button
                            type="button"
                            onClick={() =>
                              setVideoModal({
                                videoId: ytId,
                                startSec: 0,
                                title: t.title
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Xem bài giảng Video</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ================= TAB 3: LỊCH SỬ LÀM BÀI CỦA HỌC SINH ================= */}
            {activeTab === 'history' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 font-bold text-slate-900">
                  Lịch sử nộp bài của {currentUser.fullName}
                </div>
                {myResults.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Em chưa nộp bài thi nào. Hãy vào mục Phòng Luyện Đề để bắt đầu nhé!
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myResults.map((r) => (
                      <div
                        key={r.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        <div>
                          <div className="font-bold text-sm text-slate-900">{r.tenDe}</div>
                          <div className="text-xs text-slate-500">
                            Nộp lúc: {r.submittedAt} • Làm trong {r.durationMinutes} phút • Đúng{' '}
                            {r.correctCount}/{r.totalQuestions || 22} câu
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 font-extrabold text-sm">
                            {r.totalScore} điểm
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewingResult(r)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                          >
                            Xem chi tiết & Video
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ================= ADMIN 1: QUẢN LÝ ĐỀ THI ================= */}
            {isAdmin && activeTab === 'admin_exams' && (
              <div className="space-y-6">
                {/* Form đưa đề mới lên */}
                <form
                  onSubmit={handleCreateExam}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
                >
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Quản lý Đề thi (Tự động lưu Drive + Sheets & AI đọc đáp án)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Đưa file Đề & Đáp án từ web → tự lưu vào Google Drive → tự ghi link và đáp án vào Google Sheet.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tên đề thi *
                      </label>
                      <input
                        type="text"
                        required
                        value={newExamTitle}
                        onChange={(e) => setNewExamTitle(e.target.value)}
                        placeholder="VD: Toán 9 - Cuối HKI - Đề số 4"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Chuyên đề / Kỳ thi
                      </label>
                      <input
                        type="text"
                        value={newExamTopic}
                        onChange={(e) => setNewExamTopic(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Thời gian làm bài (phút)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={newExamDuration}
                        onChange={(e) => setNewExamDuration(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tệp Đề thi (PDF) *
                      </label>
                      <input
                        type="file"
                        accept=".pdf"
                        required
                        onChange={(e) => setNewExamFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tệp Đáp án & Lời giải chi tiết (PDF - để AI tự bóc tách đáp án)
                      </label>
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => setNewAnswerFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Link / ID Video YouTube chữa đề (Tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={newExamYoutube}
                        onChange={(e) => setNewExamYoutube(e.target.value)}
                        placeholder="VD: https://youtu.be/..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mô tả mốc thời gian từng câu (Tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={newExamTimestamps}
                        onChange={(e) => setNewExamTimestamps(e.target.value)}
                        placeholder="VD: 1:48 Phần I Câu 1; 15:45 Phần II Câu 1..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isCreatingExam}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm disabled:opacity-50"
                    >
                      <CloudUpload className="w-4 h-4" />
                      <span>
                        {isCreatingExam
                          ? 'Đang tải Drive & AI đọc đáp án...'
                          : 'Tạo đề & Đồng bộ Drive + Sheets'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Danh sách đề thi hiện có */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
                    Danh sách đề thi đã tạo ({appState.exams.length})
                  </div>
                  <div className="divide-y divide-slate-100">
                    {appState.exams.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-sm text-slate-900">{ex.title}</div>
                          <div className="text-xs text-slate-500">
                            Mã: {ex.code} • {ex.totalQuestions} câu • {ex.durationMinutes} phút •
                            Đáp án: <span className="font-semibold text-indigo-600">{ex.answerMode}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingExam(JSON.parse(JSON.stringify(ex)))
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Sửa đáp án chuẩn</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteExam(ex.id)}
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                            title="Xóa đề"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ================= ADMIN 2: QUẢN LÝ CHUYÊN ĐỀ ================= */}
            {isAdmin && activeTab === 'admin_topics' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleCreateTopic}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
                >
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Thêm Chuyên đề & Tài liệu ôn tập
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tên chuyên đề *
                      </label>
                      <input
                        type="text"
                        required
                        value={topicTitle}
                        onChange={(e) => setTopicTitle(e.target.value)}
                        placeholder="VD: Chuyên đề 5 - Hệ thức lượng trong tam giác vuông"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Link Video bài giảng YouTube
                      </label>
                      <input
                        type="text"
                        value={topicYoutube}
                        onChange={(e) => setTopicYoutube(e.target.value)}
                        placeholder="https://youtu.be/..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={topicDesc}
                        onChange={(e) => setTopicDesc(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tài liệu đính kèm (PDF)
                      </label>
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => setTopicFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-bold"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingTopic}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isSavingTopic ? 'Đang lưu...' : 'Thêm chuyên đề'}</span>
                    </button>
                  </div>
                </form>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
                  {appState.topics.map((t) => (
                    <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-sm text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500">{t.description || 'Không có mô tả'}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm('Xóa chuyên đề này?')) return;
                          await persistAndSyncState(
                            {
                              ...appState,
                              topics: appState.topics.filter((item) => item.id !== t.id)
                            },
                            'Đã xóa chuyên đề.'
                          );
                        }}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ================= ADMIN 3: QUẢN LÝ TÀI KHOẢN HỌC SINH ================= */}
            {isAdmin && activeTab === 'admin_students' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Thêm lẻ 1 học sinh */}
                  <form
                    onSubmit={handleAddSingleStudent}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
                  >
                    <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-indigo-600" />
                      <span>Thêm tài khoản học sinh mới</span>
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Họ và tên HS *"
                        value={newStuName}
                        onChange={(e) => setNewStuName(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Lớp (VD: 9A4)"
                        value={newStuClass}
                        onChange={(e) => setNewStuClass(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Tên đăng nhập *"
                        value={newStuUser}
                        onChange={(e) => setNewStuUser(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Mật khẩu *"
                        value={newStuPass}
                        onChange={(e) => setNewStuPass(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
                    >
                      Thêm học sinh
                    </button>
                  </form>

                  {/* Tạo hàng loạt */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                    <h3 className="font-bold text-base text-slate-900">
                      Tạo nhanh hàng loạt (Mỗi dòng 1 học sinh)
                    </h3>
                    <textarea
                      rows={3}
                      value={bulkStudentText}
                      onChange={(e) => setBulkStudentText(e.target.value)}
                      placeholder="Định dạng: Họ tên, Tên đăng nhập, Mật khẩu, Lớp&#10;VD: Nguyễn Văn An, nguyenvanan, 12052012, 9A4"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleBulkAddStudents}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                    >
                      Tạo danh sách tài khoản
                    </button>
                  </div>
                </div>

                {/* Bảng danh sách học sinh */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="font-bold text-sm text-slate-900">
                      Danh sách học sinh ({filteredStudents.length})
                    </span>
                    <div className="relative w-64">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Tìm theo tên, tài khoản, lớp..."
                        className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3">Họ và tên</th>
                          <th className="px-4 py-3">Lớp</th>
                          <th className="px-4 py-3">Tài khoản</th>
                          <th className="px-4 py-3">Mật khẩu</th>
                          <th className="px-4 py-3">Số đề đã thi</th>
                          <th className="px-4 py-3">Điểm cao nhất</th>
                          <th className="px-4 py-3">Trạng thái</th>
                          <th className="px-4 py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredStudents.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-bold text-slate-900">{s.fullName}</td>
                            <td className="px-4 py-2.5">{s.studentClass}</td>
                            <td className="px-4 py-2.5 font-mono text-indigo-700">{s.username}</td>
                            <td className="px-4 py-2.5 font-mono text-slate-600">{s.password}</td>
                            <td className="px-4 py-2.5">{s.examsTakenCount || 0}</td>
                            <td className="px-4 py-2.5 font-bold text-emerald-700">
                              {s.highestScore !== null && s.highestScore !== undefined
                                ? `${s.highestScore}đ`
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  s.status === 'Hoạt động'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {s.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => toggleUserStatus(s.id)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                                title="Khóa / Mở khóa tài khoản"
                              >
                                {s.status === 'Hoạt động' ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ================= ADMIN 4: BẢNG ĐIỂM & THỐNG KÊ ================= */}
            {isAdmin && activeTab === 'admin_results' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={resultExamFilter}
                      onChange={(e) => setResultExamFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      <option value="ALL">Tất cả đề thi</option>
                      {appState.exams.map((ex) => (
                        <option key={ex.id} value={ex.code}>
                          {ex.title}
                        </option>
                      ))}
                    </select>

                    <select
                      value={resultClassFilter}
                      onChange={(e) => setResultClassFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      <option value="ALL">Tất cả lớp</option>
                      {uniqueClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          Lớp {cls}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => exportResultsCsv(filteredResults)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất file Excel / CSV</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Học sinh</th>
                        <th className="px-4 py-3">Lớp</th>
                        <th className="px-4 py-3">Đề thi</th>
                        <th className="px-4 py-3">P.I</th>
                        <th className="px-4 py-3">P.II</th>
                        <th className="px-4 py-3">P.III</th>
                        <th className="px-4 py-3">Tổng điểm</th>
                        <th className="px-4 py-3">Thời điểm nộp</th>
                        <th className="px-4 py-3 text-right">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredResults.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{r.studentName}</td>
                          <td className="px-4 py-2.5">{r.studentClass}</td>
                          <td className="px-4 py-2.5">{r.tenDe}</td>
                          <td className="px-4 py-2.5">{r.scoreP1}</td>
                          <td className="px-4 py-2.5">{r.scoreP2}</td>
                          <td className="px-4 py-2.5">{r.scoreP3}</td>
                          <td className="px-4 py-2.5 font-extrabold text-indigo-700">
                            {r.totalScore}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{r.submittedAt}</td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setViewingResult(r)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold"
                            >
                              Xem bài
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ================= ADMIN 5: CẤU HÌNH HỆ THỐNG ================= */}
            {isAdmin && activeTab === 'admin_settings' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-2xl space-y-4">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Cấu hình kết nối Google Sheets, Drive & Gemini AI
                </h2>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên ứng dụng hiển thị
                  </label>
                  <input
                    type="text"
                    value={appState.settings.appTitle}
                    onChange={(e) =>
                      setAppState({
                        ...appState,
                        settings: { ...appState.settings, appTitle: e.target.value }
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    URL Google Apps Script Web App
                  </label>
                  <input
                    type="text"
                    value={appState.settings.gasApiUrl}
                    onChange={(e) =>
                      setAppState({
                        ...appState,
                        settings: { ...appState.settings, gasApiUrl: e.target.value }
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ID Thư mục gốc trên Google Drive (Kho Đề Ôn Luyện)
                  </label>
                  <input
                    type="text"
                    value={appState.settings.driveRootFolderId}
                    onChange={(e) =>
                      setAppState({
                        ...appState,
                        settings: { ...appState.settings, driveRootFolderId: e.target.value }
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gemini API Key (Dùng để tự động đọc đáp án PDF & nhận xét bài làm)
                  </label>
                  <input
                    type="password"
                    value={appState.settings.geminiApiKey}
                    onChange={(e) =>
                      setAppState({
                        ...appState,
                        settings: { ...appState.settings, geminiApiKey: e.target.value }
                      })
                    }
                    placeholder="AIzaSy..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div className="flex items-center justify-between pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Khôi phục cài đặt mặc định ban đầu?')) {
                        const fresh = resetAppState();
                        setAppState(fresh);
                        showToast('Đã khôi phục mặc định.');
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    Khôi phục mặc định
                  </button>

                  <button
                    type="button"
                    onClick={() => persistAndSyncState(appState, 'Đã lưu cấu hình hệ thống!')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>Lưu cấu hình</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ================= MODAL SỬA ĐÁP ÁN CHUẨN ĐỀ THI (ADMIN) ================= */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">
                Chỉnh sửa đáp án chuẩn: {editingExam.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Link / ID Video YouTube chữa đề
                  </label>
                  <input
                    type="text"
                    value={editingExam.youtubeVideoId || ''}
                    onChange={(e) =>
                      setEditingExam({ ...editingExam, youtubeVideoId: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Thời gian làm bài (phút)
                  </label>
                  <input
                    type="number"
                    value={editingExam.durationMinutes}
                    onChange={(e) =>
                      setEditingExam({
                        ...editingExam,
                        durationMinutes: Number(e.target.value) || 90
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {(editingExam.questions || []).map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="font-bold text-slate-800 w-28">
                      Phần {q.part} - Câu {q.num}
                    </div>

                    <input
                      type="text"
                      value={q.topic || ''}
                      onChange={(e) => {
                        const nextQ = [...editingExam.questions];
                        nextQ[idx] = { ...q, topic: e.target.value };
                        setEditingExam({ ...editingExam, questions: nextQ });
                      }}
                      placeholder="Chuyên đề câu"
                      className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-slate-300 bg-white"
                    />

                    {q.part === 1 && (
                      <select
                        value={q.answer}
                        onChange={(e) => {
                          const nextQ = [...editingExam.questions];
                          nextQ[idx] = { ...q, answer: e.target.value };
                          setEditingExam({ ...editingExam, questions: nextQ });
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white font-bold"
                      >
                        {['A', 'B', 'C', 'D'].map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {q.part === 2 && (
                      <div className="flex items-center gap-2">
                        {['a', 'b', 'c', 'd'].map((sub) => (
                          <label key={sub} className="flex items-center gap-1 font-semibold">
                            <span>{sub})</span>
                            <select
                              value={q.answer?.[sub] || 'True'}
                              onChange={(e) => {
                                const nextQ = [...editingExam.questions];
                                nextQ[idx] = {
                                  ...q,
                                  answer: { ...(q.answer || {}), [sub]: e.target.value }
                                };
                                setEditingExam({ ...editingExam, questions: nextQ });
                              }}
                              className="px-1.5 py-0.5 rounded border border-slate-300 bg-white"
                            >
                              <option value="True">Đúng</option>
                              <option value="False">Sai</option>
                            </select>
                          </label>
                        ))}
                      </div>
                    )}

                    {q.part === 3 && (
                      <input
                        type="text"
                        maxLength={4}
                        value={q.answer}
                        onChange={(e) => {
                          const nextQ = [...editingExam.questions];
                          nextQ[idx] = { ...q, answer: e.target.value };
                          setEditingExam({ ...editingExam, questions: nextQ });
                        }}
                        className="w-20 px-2.5 py-1 rounded border border-slate-300 bg-white font-mono font-bold text-center"
                      />
                    )}

                    <div className="flex items-center gap-1">
                      <span className="text-slate-400">Giây YT:</span>
                      <input
                        type="number"
                        min={0}
                        value={q.timestampSec || 0}
                        onChange={(e) => {
                          const nextQ = [...editingExam.questions];
                          nextQ[idx] = { ...q, timestampSec: Number(e.target.value) || 0 };
                          setEditingExam({ ...editingExam, questions: nextQ });
                        }}
                        className="w-16 px-2 py-1 rounded border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveEditedExam}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Lưu đáp án chuẩn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL PHÁT VIDEO YOUTUBE THEO MỐC THỜI GIAN ================= */}
      {videoModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-700">
            <div className="px-4 py-3 flex items-center justify-between text-white border-b border-slate-800">
              <span className="font-bold text-sm truncate">{videoModal.title}</span>
              <button
                type="button"
                onClick={() => setVideoModal(null)}
                className="p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${videoModal.videoId}?start=${
                  videoModal.startSec || 0
                }&autoplay=1`}
                title={videoModal.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL XEM TÀI LIỆU / LỜI GIẢI PDF ================= */}
      {docPreviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm truncate">{docPreviewModal.title}</span>
              <button
                type="button"
                onClick={() => setDocPreviewModal(null)}
                className="p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <iframe
              src={toDrivePreviewUrl(docPreviewModal.url)}
              title={docPreviewModal.title}
              className="w-full flex-1 border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}
