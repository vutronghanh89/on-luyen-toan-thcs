import React, { useState, useEffect, useMemo } from "react";
import {
  LogOut, Home, Users, FileText, BookOpen, Layers, Download, Settings,
  Plus, Edit3, Trash2, Lock, Unlock, Play, ZoomIn, ZoomOut, Maximize2,
  Minimize2, CheckCircle2, XCircle, AlertTriangle, Sparkles, Clock,
  Award, BarChart3, ChevronRight, ArrowLeft, Columns, FileCheck2,
  Youtube, HardDrive, Key, RefreshCw, ExternalLink, Check
} from "lucide-react";
import { loadAppState, saveAppState, resetAppState, syncWithGoogleSheets } from "./services/storageService";
import {
  extractYouTubeId,
  normalizeDrivePreviewUrl,
  parseTimestampsWithAI,
  generateStudentAIFeedback
} from "./services/geminiService";

function formatSecondsToMMSS(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function nowFormatted() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function App() {
  const [appState, setAppState] = useState(() => loadAppState());
  const [currentUser, setCurrentUser] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg, type = "success") => {
    setToastMsg({ msg, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const updateState = (updater) => {
    setAppState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveAppState(next);
      if (next.settings?.gasApiUrl) {
        syncWithGoogleSheets(next.settings.gasApiUrl, "SAVE_STATE", next);
      }
      return next;
    });
  };

  // Theo dõi thời gian hoạt động của học sinh theo từng phút
  useEffect(() => {
    if (!currentUser || currentUser.role !== "STUDENT") return;
    const interval = setInterval(() => {
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id
            ? { ...u, totalTimeMinutes: (u.totalTimeMinutes || 0) + 1 }
            : u
        )
      }));
    }, 60000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  const handleLogin = (username, password) => {
    const u = appState.users.find(
      (x) =>
        x.username.trim().toLowerCase() === username.trim().toLowerCase() &&
        String(x.password).trim() === String(password).trim()
    );
    if (!u) {
      return { ok: false, message: "Tên đăng nhập hoặc mật khẩu không chính xác!" };
    }
    if (u.status !== "Hoạt động") {
      return { ok: false, message: "Tài khoản của em đang tạm khóa. Vui lòng liên hệ thầy giáo!" };
    }
    const loginTime = nowFormatted();
    const updatedUser = { ...u, lastLoginAt: loginTime };
    updateState((prev) => ({
      ...prev,
      users: prev.users.map((item) => (item.id === u.id ? updatedUser : item))
    }));
    setCurrentUser(updatedUser);
    return { ok: true };
  };

  const handleLogout = () => {
    setCurrentUser(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {toastMsg && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-white text-sm font-medium transition-all ${
            toastMsg.type === "error" ? "bg-rose-600" : "bg-emerald-600"
          }`}
        >
          {toastMsg.type === "error" ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toastMsg.msg}</span>
        </div>
      )}

      {!currentUser ? (
        <LoginView
          appTitle={appState.settings.appTitle}
          schoolName={appState.settings.schoolName}
          onLogin={handleLogin}
        />
      ) : currentUser.role === "ADMIN" ? (
        <AdminPortal
          appState={appState}
          updateState={updateState}
          currentUser={currentUser}
          onLogout={handleLogout}
          showToast={showToast}
        />
      ) : (
        <StudentPortal
          appState={appState}
          updateState={updateState}
          currentUser={currentUser}
          onLogout={handleLogout}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// 1. MÀN HÌNH ĐĂNG NHẬP
// ============================================================================
function LoginView({ appTitle, schoolName, onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submitForm = (e) => {
    e.preventDefault();
    setError("");
    const res = onLogin(username, password);
    if (!res.ok) setError(res.message);
  };

  const quickLogin = (u, p) => {
    setUsername(u);
    setPassword(p);
    const res = onLogin(u, p);
    if (!res.ok) setError(res.message);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-100 p-8">
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 text-white shadow-md mb-4">
            <BookOpen className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-800">{appTitle}</h1>
          <p className="text-sm text-slate-500 mt-1">{schoolName} • Hệ thống học & thi trực tuyến</p>
        </div>

        <form onSubmit={submitForm} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Tên đăng nhập</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập tên đăng nhập (VD: admin hoặc hocsinh01)"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Mật khẩu</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md transition cursor-pointer"
          >
            Đăng nhập hệ thống
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="text-xs text-center text-slate-400 mb-3">Truy cập nhanh bản thử nghiệm</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => quickLogin("admin", "123456")}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition"
            >
              👨‍🏫 Giáo viên (Admin)
            </button>
            <button
              type="button"
              onClick={() => quickLogin("hocsinh01", "123456")}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              🎓 Học sinh (hocsinh01)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. CỔNG QUẢN TRỊ GIÁO VIÊN (ADMIN)
// ============================================================================
function AdminPortal({ appState, updateState, onLogout, showToast }) {
  const [activeTab, setActiveTab] = useState("students");

  const navItems = [
    { id: "overview", label: "Tổng quan & API", icon: BarChart3 },
    { id: "students", label: "Quản lý Học sinh", icon: Users },
    { id: "exams", label: "Quản lý Đề thi", icon: FileText },
    { id: "lessons", label: "Quản lý Bài học", icon: BookOpen },
    { id: "topics", label: "Quản lý Chuyên đề", icon: Layers },
    { id: "export", label: "Xuất Chuyên đề & Sao lưu", icon: Download }
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar tối màu chuẩn giao diện thầy yêu cầu */}
      <aside className="w-full md:w-64 bg-[#2c3e50] text-white flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-700">
          <div className="text-xs uppercase tracking-wider text-blue-300 font-bold">
            {appState.settings.appTitle}
          </div>
          <div className="text-lg font-extrabold mt-1 tracking-wide">HỆ THỐNG QUẢN LÝ</div>
        </div>

        <nav className="flex-1 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-5 py-3.5 text-sm font-medium transition text-left ${
                  active
                    ? "bg-[#34495e] text-white border-l-4 border-blue-400 font-semibold"
                    : "text-slate-300 hover:bg-[#34495e]/60 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 md:p-8 overflow-y-auto">
        {activeTab === "overview" && (
          <AdminOverviewTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
        {activeTab === "students" && (
          <AdminStudentsTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
        {activeTab === "exams" && (
          <AdminExamsTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
        {activeTab === "lessons" && (
          <AdminLessonsTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
        {activeTab === "topics" && (
          <AdminTopicsTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
        {activeTab === "export" && (
          <AdminExportTab appState={appState} updateState={updateState} showToast={showToast} />
        )}
      </main>
    </div>
  );
}

// --- TAB: TỔNG QUAN & CẤU HÌNH API ---
function AdminOverviewTab({ appState, updateState, showToast }) {
  const [apiKey, setApiKey] = useState(appState.settings.geminiApiKey || "");
  const [gasUrl, setGasUrl] = useState(appState.settings.gasApiUrl || "");
  const [appTitle, setAppTitle] = useState(appState.settings.appTitle || "");

  const students = appState.users.filter((u) => u.role === "STUDENT");
  const avgScore =
    appState.results.length > 0
      ? (appState.results.reduce((sum, r) => sum + Number(r.totalScore || 0), 0) / appState.results.length).toFixed(2)
      : "0.00";

  const handleSaveSettings = (e) => {
    e.preventDefault();
    updateState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        appTitle,
        geminiApiKey: apiKey.trim(),
        gasApiUrl: gasUrl.trim()
      }
    }));
    showToast("Đã lưu cấu hình hệ thống & API thành công!");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Tổng quan Hệ thống & Kết nối API</h2>
        <p className="text-sm text-slate-500 mt-1">
          Kiến trúc GitHub + Google Drive PDF + YouTube Timestamp + Gemini AI
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="text-xs font-semibold text-slate-400 uppercase">Học sinh</div>
          <div className="text-3xl font-extrabold text-blue-600 mt-1">{students.length}</div>
          <div className="text-xs text-slate-500 mt-1">Tài khoản đang quản lý</div>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="text-xs font-semibold text-slate-400 uppercase">Kho Đề thi</div>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">{appState.exams.length}</div>
          <div className="text-xs text-slate-500 mt-1">Đề PDF + Đáp án chuẩn</div>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="text-xs font-semibold text-slate-400 uppercase">Bài học & Chuyên đề</div>
          <div className="text-3xl font-extrabold text-indigo-600 mt-1">
            {appState.lessons.length + appState.topics.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {appState.lessons.length} bài giảng • {appState.topics.length} chuyên đề
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="text-xs font-semibold text-slate-400 uppercase">Điểm trung bình</div>
          <div className="text-3xl font-extrabold text-amber-600 mt-1">{avgScore}</div>
          <div className="text-xs text-slate-500 mt-1">Trên {appState.results.length} lượt nộp bài</div>
        </div>
      </div>

      {/* Cấu hình API */}
      <form onSubmit={handleSaveSettings} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Key className="w-5 h-5 text-blue-600" />
          <span>Cấu hình Gemini API & Đồng bộ Google Sheets</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Tên hiển thị Web App</label>
            <input
              type="text"
              value={appTitle}
              onChange={(e) => setAppTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Gemini API Key (Tách Timestamp & Nhận xét AI)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">
            URL Google Apps Script Web App (Tùy chọn - để đồng bộ dữ liệu nhiều thiết bị qua Google Sheets)
          </label>
          <input
            type="url"
            value={gasUrl}
            onChange={(e) => setGasUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <p className="text-xs text-slate-500 mt-1">
            Nếu để trống, ứng dụng hoạt động độc lập cực nhanh trên trình duyệt và có thể sao lưu/khôi phục qua file JSON.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition"
          >
            Lưu cấu hình
          </button>
        </div>
      </form>
    </div>
  );
}

// --- TAB 2.1.1: QUẢN LÝ HỌC SINH + THỐNG KÊ CHI TIẾT ---
function AdminStudentsTab({ appState, updateState, showToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [form, setForm] = useState({
    username: "",
    password: "",
    fullName: "",
    studentClass: "",
    school: "THCS Chấn Hưng",
    phone: "",
    email: ""
  });

  const students = appState.users.filter(
    (u) =>
      u.role === "STUDENT" &&
      (u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.studentClass || "").toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const openAddModal = () => {
    setEditingStudent(null);
    setForm({
      username: "",
      password: "",
      fullName: "",
      studentClass: "",
      school: "THCS Chấn Hưng",
      phone: "",
      email: ""
    });
    setModalOpen(true);
  };

  const openEditModal = (stu) => {
    setEditingStudent(stu);
    setForm({
      username: stu.username,
      password: stu.password,
      fullName: stu.fullName,
      studentClass: stu.studentClass || "",
      school: stu.school || "THCS Chấn Hưng",
      phone: stu.phone || "",
      email: stu.email || ""
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editingStudent) {
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === editingStudent.id
            ? {
                ...u,
                password: form.password,
                fullName: form.fullName,
                studentClass: form.studentClass,
                school: form.school,
                phone: form.phone,
                email: form.email
              }
            : u
        )
      }));
      showToast("Đã cập nhật thông tin học sinh!");
    } else {
      const exists = appState.users.some(
        (u) => u.username.toLowerCase() === form.username.trim().toLowerCase()
      );
      if (exists) {
        showToast("Tên đăng nhập đã tồn tại!", "error");
        return;
      }
      const newStu = {
        id: "STU_" + Date.now(),
        username: form.username.trim(),
        password: form.password.trim(),
        role: "STUDENT",
        fullName: form.fullName.trim(),
        studentClass: form.studentClass.trim(),
        school: form.school.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        status: "Hoạt động",
        createdAt: nowFormatted(),
        lastLoginAt: "Chưa đăng nhập",
        totalTimeMinutes: 0,
        exercisesCompleted: 0,
        examsCompleted: 0
      };
      updateState((prev) => ({
        ...prev,
        users: [...prev.users, newStu]
      }));
      showToast("Đã thêm học sinh mới!");
    }
    setModalOpen(false);
  };

  const toggleLock = (stu) => {
    const nextStatus = stu.status === "Hoạt động" ? "Đã khóa" : "Hoạt động";
    updateState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === stu.id ? { ...u, status: nextStatus } : u))
    }));
    showToast(`Đã chuyển trạng thái ${stu.username} sang ${nextStatus}`);
  };

  const deleteStudent = (stu) => {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn tài khoản ${stu.username} (${stu.fullName})?`)) return;
    updateState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== stu.id)
    }));
    showToast("Đã xóa tài khoản học sinh!");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Quản lý Học sinh</h2>
          <p className="text-sm text-slate-500">
            Quản lý tài khoản và theo dõi thống kê học tập chi tiết của từng học sinh
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm Học sinh</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo username, họ tên hoặc lớp..."
            className="w-full max-w-sm px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
          <span className="text-xs font-semibold text-slate-500 shrink-0">
            Tổng số: {students.length} học sinh
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
                <th className="py-3.5 px-4 font-bold">Username</th>
                <th className="py-3.5 px-4 font-bold">Họ Tên</th>
                <th className="py-3.5 px-4 font-bold">Lớp - Trường</th>
                <th className="py-3.5 px-4 font-bold">Mật khẩu</th>
                <th className="py-3.5 px-4 font-bold">Trạng thái</th>
                <th className="py-3.5 px-4 font-bold">Thời gian tạo TK</th>
                <th className="py-3.5 px-4 font-bold">Thời gian vào web</th>
                <th className="py-3.5 px-4 font-bold text-center">Bài tập đã làm</th>
                <th className="py-3.5 px-4 font-bold text-center">Đề đã làm</th>
                <th className="py-3.5 px-4 font-bold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((stu) => (
                <tr key={stu.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 px-4 font-bold text-slate-800">{stu.username}</td>
                  <td className="py-3 px-4 font-medium text-slate-700">{stu.fullName}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {stu.studentClass} - {stu.school}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-500">{stu.password}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        stu.status === "Hoạt động"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {stu.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">{stu.createdAt || "—"}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div>{stu.lastLoginAt || "Chưa vào"}</div>
                    <div className="text-[11px] text-blue-600 font-semibold">
                      Tổng: {stu.totalTimeMinutes || 0} phút
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-xs">
                      {stu.exercisesCompleted || 0}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-700 font-bold text-xs">
                      {stu.examsCompleted || 0}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      onClick={() => openEditModal(stu)}
                      className="px-2.5 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold"
                    >
                      Sửa
                    </button>
                    <button
                      onClick={() => toggleLock(stu)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        stu.status === "Hoạt động"
                          ? "bg-amber-400 hover:bg-amber-500 text-slate-900"
                          : "bg-emerald-500 hover:bg-emerald-600 text-white"
                      }`}
                    >
                      {stu.status === "Hoạt động" ? "Khóa" : "Mở"}
                    </button>
                    <button
                      onClick={() => deleteStudent(stu)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Thêm / Cập nhật Học sinh */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">
                {editingStudent ? "Cập nhật Học Sinh" : "Thêm Học Sinh Mới"}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl">
                ×
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">User (*)</label>
                  <input
                    type="text"
                    required
                    readOnly={!!editingStudent}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-300 text-sm ${
                      editingStudent ? "bg-slate-100 text-slate-500" : ""
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Pass (*)</label>
                  <input
                    type="text"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Họ tên (*)</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lớp</label>
                  <input
                    type="text"
                    value={form.studentClass}
                    onChange={(e) => setForm({ ...form, studentClass: e.target.value })}
                    placeholder="VD: 9A4"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Trường</label>
                  <input
                    type="text"
                    value={form.school}
                    onChange={(e) => setForm({ ...form, school: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">SĐT</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition"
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

// --- TAB 2.1.2: QUẢN LÝ ĐỀ THI (DRIVE PDF + YOUTUBE TIMESTAMP AI + ĐÁP ÁN 3 PHẦN) ---
function AdminExamsTab({ appState, updateState, showToast }) {
  const [tenDe, setTenDe] = useState("");
  const [chuyenDe, setChuyenDe] = useState("Tổng hợp Ôn thi vào 10");
  const [videoLink, setVideoLink] = useState("");
  const [thoiGian, setThoiGian] = useState(90);
  const [videoDesc, setVideoDesc] = useState("");
  const [pdfDeUrl, setPdfDeUrl] = useState("");
  const [pdfDapAnUrl, setPdfDapAnUrl] = useState("");
  const [parsingAI, setParsingAI] = useState(false);

  // Cấu hình số câu mặc định 3 phần (12 - 4 - 6)
  const [p1Answers, setP1Answers] = useState(Array(12).fill("A"));
  const [p2Answers, setP2Answers] = useState(
    Array.from({ length: 4 }, () => ({ a: "True", b: "False", c: "True", d: "False" }))
  );
  const [p3Answers, setP3Answers] = useState(Array(6).fill("0"));
  const [parsedTimestamps, setParsedTimestamps] = useState([]);

  // Modal sửa đề
  const [editingExam, setEditingExam] = useState(null);

  const handleLocalPdfSelect = (e, setter) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setter(blobUrl);
    showToast(`Đã nạp file ${file.name} vào khung xem trước!`);
  };

  const handleAnalyzeTimestamps = async () => {
    if (!videoDesc.trim()) {
      showToast("Vui lòng dán mô tả mốc thời gian từ YouTube trước!", "error");
      return;
    }
    setParsingAI(true);
    try {
      const res = await parseTimestampsWithAI(appState.settings.geminiApiKey, videoDesc);
      setParsedTimestamps(res);
      showToast(`AI đã tách thành công ${res.length} mốc thời gian câu hỏi!`);
    } catch (err) {
      showToast("Lỗi phân tích timestamp: " + err.message, "error");
    } finally {
      setParsingAI(false);
    }
  };

  const handleCreateExam = async (e) => {
    e.preventDefault();
    let tsList = parsedTimestamps;
    if (tsList.length === 0 && videoDesc.trim()) {
      tsList = await parseTimestampsWithAI(appState.settings.geminiApiKey, videoDesc);
    }

    const findTs = (part, num) => {
      const found = tsList.find((x) => Number(x.part) === part && Number(x.num) === num);
      return found ? found.timestampSec : 0;
    };
    const findTopic = (part, num) => {
      const found = tsList.find((x) => Number(x.part) === part && Number(x.num) === num);
      return found ? found.topic : chuyenDe;
    };

    const maDe = "DE" + Date.now();
    const questions = [];

    p1Answers.forEach((ans, idx) => {
      questions.push({
        id: `${maDe}_P1_${idx + 1}`,
        part: 1,
        num: idx + 1,
        topic: findTopic(1, idx + 1),
        answer: ans,
        timestampSec: findTs(1, idx + 1)
      });
    });

    p2Answers.forEach((ansObj, idx) => {
      questions.push({
        id: `${maDe}_P2_${idx + 1}`,
        part: 2,
        num: idx + 1,
        topic: findTopic(2, idx + 1),
        answer: ansObj,
        timestampSec: findTs(2, idx + 1)
      });
    });

    p3Answers.forEach((ans, idx) => {
      questions.push({
        id: `${maDe}_P3_${idx + 1}`,
        part: 3,
        num: idx + 1,
        topic: findTopic(3, idx + 1),
        answer: String(ans).trim(),
        timestampSec: findTs(3, idx + 1)
      });
    });

    const newExam = {
      maDe,
      tenDe: tenDe.trim(),
      chuyenDe: chuyenDe.trim(),
      thoiGian: Number(thoiGian) || 90,
      ngayTao: new Date().toLocaleDateString("vi-VN"),
      trangThai: "Đã tạo xong",
      videoId: extractYouTubeId(videoLink),
      videoDesc,
      pdfDeDriveId: pdfDeUrl.trim() || "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      pdfDapAnDriveId: pdfDapAnUrl.trim() || pdfDeUrl.trim() || "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      questions
    };

    updateState((prev) => ({
      ...prev,
      exams: [newExam, ...prev.exams]
    }));

    setTenDe("");
    setVideoLink("");
    setVideoDesc("");
    setPdfDeUrl("");
    setPdfDapAnUrl("");
    setParsedTimestamps([]);
    showToast("Đã tạo đề thi mới & liên kết PDF Drive + Timestamp YouTube thành công!");
  };

  const handleDeleteExam = (maDe, title) => {
    if (!window.confirm(`Xác nhận xóa đề thi "${title}"?`)) return;
    updateState((prev) => ({
      ...prev,
      exams: prev.exams.filter((x) => x.maDe !== maDe)
    }));
    showToast("Đã xóa đề thi!");
  };

  const handleSaveEditedExam = (e) => {
    e.preventDefault();
    updateState((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.maDe === editingExam.maDe ? editingExam : ex))
    }));
    setEditingExam(null);
    showToast("Đã cập nhật thông tin đề thi!");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Quản lý Đề thi</h2>
        <p className="text-sm text-slate-500">
          Tải đề PDF từ Google Drive, dán mô tả YouTube để AI tách Timestamp từng câu và thiết lập đáp án 3 phần
        </p>
      </div>

      {/* Form thêm đề */}
      <form onSubmit={handleCreateExam} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên Đề (*)</label>
            <input
              type="text"
              required
              value={tenDe}
              onChange={(e) => setTenDe(e.target.value)}
              placeholder="VD: Đề số 3 - HP 2026-2027"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Link Video Giải (Tùy chọn)</label>
            <input
              type="text"
              value={videoLink}
              onChange={(e) => setVideoLink(e.target.value)}
              placeholder="VD: youtube.com/watch?v=..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Thời gian (phút) (*)</label>
            <input
              type="number"
              required
              min={5}
              max={180}
              value={thoiGian}
              onChange={(e) => setThoiGian(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* Mô tả mốc thời gian YouTube + AI */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-bold text-emerald-700">
              Dán Mô tả Thời gian Video (Copy từ YouTube dán vào đây để AI tách Timestamp)
            </label>
            <button
              type="button"
              onClick={handleAnalyzeTimestamps}
              disabled={parsingAI}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{parsingAI ? "AI đang tách..." : "Xem trước AI tách Timestamp"}</span>
            </button>
          </div>
          <textarea
            rows={4}
            value={videoDesc}
            onChange={(e) => setVideoDesc(e.target.value)}
            placeholder={`Ví dụ:\nPhần I\n0:00 Câu 1\n2:48 Câu 2\nPhần II\n15:45 Câu 1\nPhần III\n49:05 Câu 1`}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
          />
          {parsedTimestamps.length > 0 && (
            <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex flex-wrap gap-2">
              {parsedTimestamps.map((t, i) => (
                <span key={i} className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-medium">
                  P{t.part}-C{t.num}: {formatSecondsToMMSS(t.timestampSec)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 1. File Đề PDF & 2. File Đáp án PDF */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              1. File Đề PDF (Link Google Drive hoặc chọn file PDF)
            </label>
            <input
              type="text"
              value={pdfDeUrl}
              onChange={(e) => setPdfDeUrl(e.target.value)}
              placeholder="Dán link Google Drive PDF hoặc ID file..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => handleLocalPdfSelect(e, setPdfDeUrl)}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              2. File Đáp án & Lời giải PDF (Link Google Drive hoặc chọn file PDF)
            </label>
            <input
              type="text"
              value={pdfDapAnUrl}
              onChange={(e) => setPdfDapAnUrl(e.target.value)}
              placeholder="Dán link Google Drive PDF đáp án..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => handleLocalPdfSelect(e, setPdfDapAnUrl)}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
            />
          </div>
        </div>

        {/* Thiết lập nhanh đáp án chuẩn 3 phần */}
        <details className="bg-slate-50 rounded-xl border border-slate-200 p-4" open>
          <summary className="text-sm font-bold text-slate-800 cursor-pointer">
            Thiết lập Đáp án chuẩn tự động chấm điểm (Phần I: {p1Answers.length} câu • Phần II: {p2Answers.length} câu • Phần III: {p3Answers.length} câu)
          </summary>

          <div className="mt-4 space-y-4">
            {/* Phần I */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-blue-700 uppercase">Phần I: Trắc nghiệm 4 lựa chọn (0.25đ/câu)</span>
                <div className="flex items-center gap-2 text-xs">
                  <span>Số câu:</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={p1Answers.length}
                    onChange={(e) => {
                      const n = Math.max(0, Math.min(40, Number(e.target.value) || 0));
                      setP1Answers(Array.from({ length: n }, (_, i) => p1Answers[i] || "A"));
                    }}
                    className="w-16 px-2 py-0.5 rounded border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-12 gap-2">
                {p1Answers.map((val, idx) => (
                  <div key={idx} className="bg-white p-2 rounded-lg border border-slate-200 text-center">
                    <div className="text-[11px] font-bold text-slate-500 mb-1">C{idx + 1}</div>
                    <select
                      value={val}
                      onChange={(e) => {
                        const copy = [...p1Answers];
                        copy[idx] = e.target.value;
                        setP1Answers(copy);
                      }}
                      className="w-full text-xs font-bold text-blue-700 bg-blue-50 rounded py-1 text-center"
                    >
                      {["A", "B", "C", "D"].map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Phần II */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-indigo-700 uppercase">Phần II: Trắc nghiệm Đúng / Sai (4 ý a, b, c, d)</span>
                <div className="flex items-center gap-2 text-xs">
                  <span>Số câu:</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={p2Answers.length}
                    onChange={(e) => {
                      const n = Math.max(0, Math.min(10, Number(e.target.value) || 0));
                      setP2Answers(
                        Array.from({ length: n }, (_, i) => p2Answers[i] || { a: "True", b: "False", c: "True", d: "False" })
                      );
                    }}
                    className="w-16 px-2 py-0.5 rounded border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {p2Answers.map((obj, idx) => (
                  <div key={idx} className="bg-white p-3 rounded-xl border border-slate-200">
                    <div className="text-xs font-bold text-slate-700 mb-2">Câu {idx + 1} (Phần II)</div>
                    <div className="grid grid-cols-4 gap-1 text-center">
                      {["a", "b", "c", "d"].map((sub) => (
                        <div key={sub}>
                          <div className="text-[11px] font-semibold text-slate-500">{sub})</div>
                          <select
                            value={obj[sub]}
                            onChange={(e) => {
                              const copy = [...p2Answers];
                              copy[idx] = { ...copy[idx], [sub]: e.target.value };
                              setP2Answers(copy);
                            }}
                            className={`w-full text-xs font-bold rounded py-1 ${
                              obj[sub] === "True" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            <option value="True">Đ</option>
                            <option value="False">S</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Phần III */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-700 uppercase">Phần III: Trả lời ngắn (Tối đa 4 ký tự)</span>
                <div className="flex items-center gap-2 text-xs">
                  <span>Số câu:</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={p3Answers.length}
                    onChange={(e) => {
                      const n = Math.max(0, Math.min(15, Number(e.target.value) || 0));
                      setP3Answers(Array.from({ length: n }, (_, i) => p3Answers[i] || "0"));
                    }}
                    className="w-16 px-2 py-0.5 rounded border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {p3Answers.map((val, idx) => (
                  <div key={idx} className="bg-white p-2 rounded-lg border border-slate-200">
                    <div className="text-[11px] font-bold text-slate-500 mb-1">Câu {idx + 1}</div>
                    <input
                      type="text"
                      maxLength={4}
                      value={val}
                      onChange={(e) => {
                        const copy = [...p3Answers];
                        copy[idx] = e.target.value;
                        setP3Answers(copy);
                      }}
                      className="w-full px-2 py-1 text-xs font-bold text-center rounded border border-slate-300"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </details>

        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition"
        >
          Lưu & Tải lên
        </button>
      </form>

      {/* Danh sách đề thi */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-800">Danh sách Đề thi</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
                <th className="py-3 px-4 font-bold">Mã Đề</th>
                <th className="py-3 px-4 font-bold">Tên Đề</th>
                <th className="py-3 px-4 font-bold">Chuyên đề</th>
                <th className="py-3 px-4 font-bold text-center">Số câu</th>
                <th className="py-3 px-4 font-bold">Ngày tải</th>
                <th className="py-3 px-4 font-bold text-right">Thao tác AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appState.exams.map((ex) => (
                <tr key={ex.maDe} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs font-bold text-slate-700">{ex.maDe}</td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{ex.tenDe}</td>
                  <td className="py-3 px-4 text-slate-600">{ex.chuyenDe}</td>
                  <td className="py-3 px-4 text-center font-bold">{ex.questions.length}</td>
                  <td className="py-3 px-4 text-slate-500 text-xs">{ex.ngayTao}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Xong
                    </span>
                    <button
                      onClick={() => setEditingExam({ ...ex })}
                      className="px-2.5 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold"
                    >
                      ✏️ Sửa
                    </button>
                    <button
                      onClick={() => handleDeleteExam(ex.maDe, ex.tenDe)}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                    >
                      🗑️ Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Cập nhật Đề thi */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">Cập nhật Đề thi</h3>
              <button onClick={() => setEditingExam(null)} className="text-slate-400 hover:text-slate-600 text-xl">
                ×
              </button>
            </div>
            <form onSubmit={handleSaveEditedExam} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên đề mới</label>
                <input
                  type="text"
                  required
                  value={editingExam.tenDe}
                  onChange={(e) => setEditingExam({ ...editingExam, tenDe: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Video chữa bài (YouTube)</label>
                <input
                  type="text"
                  value={editingExam.videoId}
                  onChange={(e) =>
                    setEditingExam({ ...editingExam, videoId: extractYouTubeId(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link PDF Đề bài (Google Drive)</label>
                <input
                  type="text"
                  value={editingExam.pdfDeDriveId}
                  onChange={(e) => setEditingExam({ ...editingExam, pdfDeDriveId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link PDF Đáp án (Google Drive)</label>
                <input
                  type="text"
                  value={editingExam.pdfDapAnDriveId}
                  onChange={(e) => setEditingExam({ ...editingExam, pdfDapAnDriveId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// --- TAB 2.1.3: QUẢN LÝ BÀI HỌC ---
function AdminLessonsTab({ appState, updateState, showToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: "", videoUrl: "", driveLink: "", hasFile: false });

  const openAdd = () => {
    setEditing(null);
    setForm({ title: "", videoUrl: "", driveLink: "", hasFile: false });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      title: item.title,
      videoUrl: item.videoUrl || "",
      driveLink: item.driveLink || "",
      hasFile: !!item.hasFile
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editing) {
      updateState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => (l.id === editing.id ? { ...l, ...form } : l))
      }));
      showToast("Đã cập nhật bài học!");
    } else {
      updateState((prev) => ({
        ...prev,
        lessons: [
          ...prev.lessons,
          { id: "BH" + Date.now(), ...form, createdAt: new Date().toLocaleDateString("vi-VN") }
        ]
      }));
      showToast("Đã thêm bài học mới!");
    }
    setModalOpen(false);
  };

  const handleDelete = (id) => {
    if (!window.confirm("Xác nhận xóa bài học này?")) return;
    updateState((prev) => ({
      ...prev,
      lessons: prev.lessons.filter((l) => l.id !== id)
    }));
    showToast("Đã xóa bài học!");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Quản lý Bài học</h2>
          <p className="text-sm text-slate-500">Kho video bài giảng YouTube kết hợp tài liệu PDF Google Drive</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm Bài học mới</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
              <th className="py-3.5 px-5 font-bold">Tên Bài Học</th>
              <th className="py-3.5 px-4 font-bold">Video / Drive</th>
              <th className="py-3.5 px-4 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {appState.lessons.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/70">
                <td className="py-3.5 px-5 font-semibold text-slate-800">{item.title}</td>
                <td className="py-3.5 px-4 space-x-2">
                  {item.videoUrl && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                      Video
                    </span>
                  )}
                  {item.driveLink ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                      Tài liệu Drive
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Không</span>
                  )}
                </td>
                <td className="py-3.5 px-4 text-right space-x-2">
                  <button
                    onClick={() => openEdit(item)}
                    className="px-3 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold"
                  >
                    Sửa
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="px-3 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">
                {editing ? "Cập nhật Bài Học" : "Thêm Bài Học Mới"}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-xl">
                ×
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Bài Học *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Video (YouTube)</label>
                <input
                  type="text"
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Drive Tài Liệu (PDF)</label>
                <input
                  type="text"
                  value={form.driveLink}
                  onChange={(e) => setForm({ ...form, driveLink: e.target.value, hasFile: !!e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Hoặc chọn file PDF đính kèm</label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setForm({ ...form, driveLink: URL.createObjectURL(f), hasFile: true });
                    }
                  }}
                  className="block w-full text-xs text-slate-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold">
                  Lưu Bài Học
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// --- TAB 2.1.4: QUẢN LÝ CHUYÊN ĐỀ ---
function AdminTopicsTab({ appState, updateState, showToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: "", description: "", videoUrl: "", driveLink: "", hasFile: false });

  const openAdd = () => {
    setEditing(null);
    setForm({ title: "", description: "", videoUrl: "", driveLink: "", hasFile: false });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description || "",
      videoUrl: item.videoUrl || "",
      driveLink: item.driveLink || "",
      hasFile: !!item.hasFile
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editing) {
      updateState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.maCD === editing.maCD ? { ...t, ...form } : t))
      }));
      showToast("Đã cập nhật chuyên đề!");
    } else {
      updateState((prev) => ({
        ...prev,
        topics: [...prev.topics, { maCD: "CD" + Date.now(), ...form }]
      }));
      showToast("Đã thêm chuyên đề mới!");
    }
    setModalOpen(false);
  };

  const handleDelete = (maCD) => {
    if (!window.confirm("Xác nhận xóa chuyên đề này?")) return;
    updateState((prev) => ({
      ...prev,
      topics: prev.topics.filter((t) => t.maCD !== maCD)
    }));
    showToast("Đã xóa chuyên đề!");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Quản lý Danh mục Chuyên đề</h2>
          <p className="text-sm text-slate-500">Hệ thống hóa các chuyên đề ôn thi trọng tâm cho học sinh</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm Chuyên đề mới</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
              <th className="py-3.5 px-4 font-bold">Mã CD</th>
              <th className="py-3.5 px-4 font-bold">Tên Chuyên Đề</th>
              <th className="py-3.5 px-4 font-bold">Link Video/Drive</th>
              <th className="py-3.5 px-4 font-bold">Tài liệu đính kèm</th>
              <th className="py-3.5 px-4 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {appState.topics.map((item) => (
              <tr key={item.maCD} className="hover:bg-slate-50/70">
                <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-600">{item.maCD}</td>
                <td className="py-3.5 px-4 font-semibold text-emerald-700">{item.title}</td>
                <td className="py-3.5 px-4">
                  {item.videoUrl && (
                    <span className="inline-flex px-2.5 py-0.5 rounded bg-rose-600 text-white text-xs font-bold">
                      Video
                    </span>
                  )}
                </td>
                <td className="py-3.5 px-4">
                  {item.driveLink || item.hasFile ? (
                    <span className="text-xs font-bold text-emerald-600">Có File</span>
                  ) : (
                    <span className="text-xs text-slate-400">Không</span>
                  )}
                </td>
                <td className="py-3.5 px-4 text-right space-x-2">
                  <button
                    onClick={() => openEdit(item)}
                    className="px-3 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold"
                  >
                    Sửa
                  </button>
                  <button
                    onClick={() => handleDelete(item.maCD)}
                    className="px-3 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editing ? "✏️ Cập nhật Chuyên Đề" : "Thêm Chuyên Đề Mới"}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-white/80 hover:text-white text-xl">
                ×
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Chuyên Đề *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Video (YouTube)</label>
                <input
                  type="text"
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link Drive Tài Liệu</label>
                <input
                  type="text"
                  value={form.driveLink}
                  onChange={(e) => setForm({ ...form, driveLink: e.target.value, hasFile: !!e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tải lên File đính kèm (.pdf)</label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setForm({ ...form, driveLink: URL.createObjectURL(f), hasFile: true });
                    }
                  }}
                  className="block w-full text-xs text-slate-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-bold">
                  Lưu Chuyên Đề
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// --- TAB: XUẤT CHUYÊN ĐỀ & SAO LƯU DỮ LIỆU ---
function AdminExportTab({ appState, updateState, showToast }) {
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(appState, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DuLieu_OnLuyenToanKHTN_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast("Đã xuất tệp sao lưu JSON thành công!");
  };

  const exportResultsCsv = () => {
    const headers = ["ID", "Học sinh", "Đề thi", "Tổng điểm", "Điểm P1", "Điểm P2", "Điểm P3", "Thời gian nộp"];
    const rows = appState.results.map((r) => [
      r.id,
      `"${r.studentName}"`,
      `"${r.tenDe}"`,
      r.totalScore,
      r.scoreP1,
      r.scoreP2,
      r.scoreP3,
      `"${r.submittedAt}"`
    ]);
    const csv = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `BangDiem_HocSinh_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    showToast("Đã xuất bảng điểm CSV mở được ngay trong Excel!");
  };

  const importJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        updateState(parsed);
        showToast("Đã khôi phục toàn bộ dữ liệu từ file JSON!");
      } catch (err) {
        showToast("File JSON không hợp lệ!", "error");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Xuất Chuyên đề & Sao lưu Dữ liệu</h2>
        <p className="text-sm text-slate-500">
          Xuất bảng điểm học sinh ra Excel (CSV) hoặc sao lưu toàn bộ ngân hàng đề & tài khoản
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-3">
          <h3 className="font-bold text-slate-800">1. Xuất Bảng điểm Học sinh (.CSV / Excel)</h3>
          <p className="text-xs text-slate-500">
            Tổng hợp điểm số chi tiết Phần I, Phần II, Phần III của toàn bộ học sinh đã nộp bài.
          </p>
          <button
            onClick={exportResultsCsv}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            ⬇️ Tải Bảng điểm (.CSV)
          </button>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-3">
          <h3 className="font-bold text-slate-800">2. Sao lưu & Khôi phục Hệ thống (.JSON)</h3>
          <p className="text-xs text-slate-500">
            Lưu trữ toàn bộ danh sách học sinh, đề thi, bài học, chuyên đề để chuyển sang máy tính khác.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={exportJson}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
            >
              ⬇️ Xuất Sao lưu (.JSON)
            </button>
            <label className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer">
              ⬆️ Khôi phục từ JSON
              <input type="file" accept=".json" onChange={importJson} className="hidden" />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. CỔNG HỌC SINH (LÀM ĐỀ PDF + HỌC BÀI + HỌC CHUYÊN ĐỀ)
// ============================================================================
function StudentPortal({ appState, updateState, currentUser, onLogout, showToast }) {
  const [view, setView] = useState("home"); // home | examList | takingExam | examResult | lessonList | studyRoom
  const [selectedExam, setSelectedExam] = useState(null);
  const [lastSubmission, setLastSubmission] = useState(null);
  const [studyItem, setStudyItem] = useState(null);
  const [studyType, setStudyType] = useState("lesson"); // lesson | topic
  const [sessionSeconds, setSessionSeconds] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setSessionSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const studentResults = appState.results.filter((r) => r.studentId === currentUser.id);

  const handleOpenStudy = (item, type) => {
    setStudyItem(item);
    setStudyType(type);
    setView("studyRoom");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Navbar xanh chuẩn giao diện Học sinh */}
      <header className="bg-blue-600 text-white shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <button
            onClick={() => setView("home")}
            className="flex items-center gap-2 font-extrabold text-base sm:text-lg tracking-tight"
          >
            <span>🎓 Ôn luyện Toán & KHTN</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-800/70 text-xs font-mono font-bold">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span>{formatSecondsToMMSS(sessionSeconds)}</span>
            </div>
            <button
              onClick={() => setView("home")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-blue-700 hover:bg-blue-50 text-xs sm:text-sm font-bold shadow-sm transition"
            >
              <Home className="w-4 h-4" />
              <span>Trang chủ</span>
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {view === "home" && (
          <div className="py-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800">
                👋 Chào mừng em <span className="text-blue-600">{currentUser.fullName}</span> quay trở lại!
              </h1>
              <p className="text-slate-500 mt-2 text-sm sm:text-base">
                Em hãy chọn một mục học tập mà em muốn hôm nay nhé:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
              <button
                onClick={() => setView("examList")}
                className="group bg-white p-8 rounded-2xl shadow-sm hover:shadow-xl border border-slate-100 hover:border-blue-300 text-center transition-all"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-3xl mb-4 group-hover:scale-110 transition">
                  🎯
                </div>
                <h2 className="text-xl font-extrabold text-slate-800 group-hover:text-blue-600">Làm đề thi</h2>
                <p className="text-sm text-slate-500 mt-2">
                  Luyện tập các đề kiểm tra, đề thi thử vào lớp 10 có chấm điểm & video giải từng câu.
                </p>
              </button>

              <button
                onClick={() => setView("lessonList")}
                className="group bg-white p-8 rounded-2xl shadow-sm hover:shadow-xl border border-slate-100 hover:border-emerald-300 text-center transition-all"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-3xl mb-4 group-hover:scale-110 transition">
                  📚
                </div>
                <h2 className="text-xl font-extrabold text-slate-800 group-hover:text-emerald-600">Học theo bài</h2>
                <p className="text-sm text-slate-500 mt-2">
                  Xem video bài giảng chi tiết kết hợp tài liệu hướng dẫn song song.
                </p>
              </button>

              <button
                onClick={() => setView("topicList")}
                className="group bg-white p-8 rounded-2xl shadow-sm hover:shadow-xl border border-slate-100 hover:border-indigo-300 text-center transition-all"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-3xl mb-4 group-hover:scale-110 transition">
                  🧩
                </div>
                <h2 className="text-xl font-extrabold text-slate-800 group-hover:text-indigo-600">Học chuyên đề</h2>
                <p className="text-sm text-slate-500 mt-2">
                  Luyện tập chuyên sâu theo từng chuyên đề ôn tập trọng tâm.
                </p>
              </button>
            </div>
          </div>
        )}

        {view === "examList" && (
          <StudentExamList
            exams={appState.exams}
            studentResults={studentResults}
            onBack={() => setView("home")}
            onStartExam={(ex) => {
              setSelectedExam(ex);
              setView("takingExam");
            }}
          />
        )}

        {view === "takingExam" && selectedExam && (
          <StudentExamRoom
            exam={selectedExam}
            currentUser={currentUser}
            updateState={updateState}
            onSubmitted={(submissionData) => {
              setLastSubmission(submissionData);
              setView("examResult");
            }}
            onCancel={() => setView("examList")}
          />
        )}

        {view === "examResult" && lastSubmission && (
          <StudentExamResultView
            submission={lastSubmission}
            apiKey={appState.settings.geminiApiKey}
            updateState={updateState}
            onBackToExams={() => setView("examList")}
          />
        )}

        {view === "lessonList" && (
          <StudentResourceList
            title="DANH SÁCH BÀI HỌC"
            items={appState.lessons}
            onBack={() => setView("home")}
            onOpen={(item) => handleOpenStudy(item, "lesson")}
          />
        )}

        {view === "topicList" && (
          <StudentResourceList
            title="DANH SÁCH CHUYÊN ĐỀ"
            items={appState.topics}
            onBack={() => setView("home")}
            onOpen={(item) => handleOpenStudy(item, "topic")}
          />
        )}

        {view === "studyRoom" && studyItem && (
          <StudentStudyRoom
            item={studyItem}
            type={studyType}
            currentUser={currentUser}
            updateState={updateState}
            showToast={showToast}
            onClose={() => setView(studyType === "lesson" ? "lessonList" : "topicList")}
          />
        )}
      </div>
    </div>
  );
}

// --- 2.2.1. DANH SÁCH ĐỀ THI + PHÂN TÍCH NĂNG LỰC ---
function StudentExamList({ exams, studentResults, onBack, onStartExam }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl sm:text-2xl font-extrabold text-blue-700 flex items-center gap-2">
          <span>🎯 Danh sách Đề thi</span>
        </h2>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-blue-50/70 border-b border-blue-100 text-slate-700">
                <th className="py-3.5 px-5 font-bold">Tên đề thi</th>
                <th className="py-3.5 px-4 font-bold">Chuyên đề</th>
                <th className="py-3.5 px-4 font-bold text-center">Thời gian</th>
                <th className="py-3.5 px-5 font-bold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exams.map((ex) => (
                <tr key={ex.maDe} className="hover:bg-slate-50">
                  <td className="py-4 px-5 font-bold text-blue-600">{ex.tenDe}</td>
                  <td className="py-4 px-4 text-slate-600">{ex.chuyenDe}</td>
                  <td className="py-4 px-4 text-center font-semibold text-slate-700">{ex.thoiGian} phút</td>
                  <td className="py-4 px-5 text-center">
                    <button
                      onClick={() => onStartExam(ex)}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
                    >
                      Vào thi ngay
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Thẻ Phân tích Năng lực */}
        <div className="bg-white rounded-2xl shadow-sm border border-amber-200 overflow-hidden h-fit">
          <div className="px-5 py-3.5 bg-amber-400 text-slate-900 font-extrabold flex items-center gap-2">
            <Award className="w-5 h-5" />
            <span>Phân tích Năng lực</span>
          </div>
          <div className="p-5 text-sm text-slate-600 space-y-3">
            {studentResults.length === 0 ? (
              <p>Hãy làm ít nhất 1 bài thi để hệ thống phân tích năng lực và gợi ý lộ trình ôn tập cho em.</p>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                  <div className="text-xs text-slate-500">Số đề đã hoàn thành</div>
                  <div className="text-2xl font-extrabold text-amber-700">{studentResults.length} đề</div>
                </div>
                <div className="text-xs space-y-2">
                  <div className="font-bold text-slate-700">Lịch sử điểm gần nhất:</div>
                  {studentResults.slice(0, 3).map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="truncate pr-2 font-medium">{r.tenDe}</span>
                      <span className="font-extrabold text-blue-600 shrink-0">{r.totalScore}/10</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- PHÒNG THI: KHUNG PDF GOOGLE DRIVE (ZOOM/FULLSCREEN) + PHIẾU TRẢ LỜI 3 PHẦN ---
function StudentExamRoom({ exam, currentUser, updateState, onSubmitted, onCancel }) {
  const [secondsLeft, setSecondsLeft] = useState((exam.thoiGian || 90) * 60);
  const [answers, setAnswers] = useState({});
  const [pdfZoom, setPdfZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutMode, setLayoutMode] = useState("split"); // split | stacked
  const [confirmOpen, setConfirmOpen] = useState(false);

  const p1 = useMemo(() => exam.questions.filter((q) => q.part === 1), [exam]);
  const p2 = useMemo(() => exam.questions.filter((q) => q.part === 2), [exam]);
  const p3 = useMemo(() => exam.questions.filter((q) => q.part === 3), [exam]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          gradeAndSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const answeredCount = useMemo(() => {
    let count = 0;
    exam.questions.forEach((q) => {
      const val = answers[q.id];
      if (q.part === 1 && val) count++;
      if (q.part === 2 && val && Object.keys(val).length > 0) count++;
      if (q.part === 3 && val !== undefined && String(val).trim() !== "") count++;
    });
    return count;
  }, [answers, exam.questions]);

  const gradeAndSubmit = (isAuto = false) => {
    let scoreP1 = 0;
    let scoreP2 = 0;
    let scoreP3 = 0;
    let correctCount = 0;
    let wrongCount = 0;

    const breakdown = exam.questions.map((q) => {
      const userAns = answers[q.id];
      let pts = 0;
      let status = "skipped"; // correct | incorrect | partial | skipped
      let userDisplay = "Chưa làm";
      let correctDisplay = "";

      if (q.part === 1) {
        correctDisplay = q.answer;
        if (userAns) {
          userDisplay = userAns;
          if (userAns.toUpperCase() === String(q.answer).toUpperCase()) {
            pts = 0.25;
            scoreP1 += pts;
            correctCount++;
            status = "correct";
          } else {
            wrongCount++;
            status = "incorrect";
          }
        } else {
          wrongCount++;
        }
      } else if (q.part === 2) {
        const std = q.answer || {};
        correctDisplay = `a)${std.a === "True" ? "Đ" : "S"}, b)${std.b === "True" ? "Đ" : "S"}, c)${std.c === "True" ? "Đ" : "S"}, d)${std.d === "True" ? "Đ" : "S"}`;
        if (userAns && Object.keys(userAns).length > 0) {
          userDisplay = ["a", "b", "c", "d"]
            .map((k) => `${k})${userAns[k] === "True" ? "Đ" : userAns[k] === "False" ? "S" : "-"}`)
            .join(", ");
          let subCorrect = 0;
          ["a", "b", "c", "d"].forEach((k) => {
            if (userAns[k] && userAns[k] === std[k]) subCorrect++;
          });
          if (subCorrect === 1) pts = 0.1;
          else if (subCorrect === 2) pts = 0.25;
          else if (subCorrect === 3) pts = 0.5;
          else if (subCorrect === 4) {
            pts = 1.0;
            correctCount++;
          }
          if (subCorrect < 4) wrongCount++;
          scoreP2 += pts;
          status = subCorrect === 4 ? "correct" : subCorrect > 0 ? "partial" : "incorrect";
        } else {
          wrongCount++;
        }
      } else if (q.part === 3) {
        correctDisplay = String(q.answer);
        if (userAns !== undefined && String(userAns).trim() !== "") {
          userDisplay = String(userAns).trim();
          const normUser = userDisplay.replace(",", ".");
          const normStd = correctDisplay.replace(",", ".");
          if (normUser === normStd) {
            pts = 0.5;
            scoreP3 += pts;
            correctCount++;
            status = "correct";
          } else {
            wrongCount++;
            status = "incorrect";
          }
        } else {
          wrongCount++;
        }
      }

      return {
        ...q,
        userDisplay,
        correctDisplay,
        status,
        points: pts
      };
    });

    const totalScore = Number((scoreP1 + scoreP2 + scoreP3).toFixed(2));
    const spentMinutes = Math.max(1, Math.round(((exam.thoiGian || 90) * 60 - secondsLeft) / 60));

    const record = {
      id: "KQ_" + Date.now(),
      studentId: currentUser.id,
      studentName: currentUser.fullName,
      maDe: exam.maDe,
      tenDe: exam.tenDe,
      totalScore,
      scoreP1: Number(scoreP1.toFixed(2)),
      scoreP2: Number(scoreP2.toFixed(2)),
      scoreP3: Number(scoreP3.toFixed(2)),
      correctCount,
      wrongCount,
      durationMinutes: spentMinutes,
      submittedAt: nowFormatted(),
      aiFeedback: ""
    };

    updateState((prev) => ({
      ...prev,
      results: [record, ...prev.results],
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, examsCompleted: (u.examsCompleted || 0) + 1 } : u
      )
    }));

    setConfirmOpen(false);
    onSubmitted({ exam, record, breakdown });
  };

  const pdfPreviewSrc = normalizeDrivePreviewUrl(exam.pdfDeDriveId);

  return (
    <div className={`${isFullscreen ? "fixed inset-0 z-50 bg-slate-100 p-3 flex flex-col" : "space-y-4"}`}>
      {/* Thanh điều khiển nổi */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-blue-700">{exam.tenDe}</h2>
          <p className="text-xs text-slate-500">
            Đã trả lời: <strong className="text-emerald-600">{answeredCount}/{exam.questions.length}</strong> câu
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-extrabold text-sm sm:text-base">
            <span>⏳ Thời gian còn lại:</span>
            <span className="font-mono">{formatSecondsToMMSS(secondsLeft)}</span>
          </div>

          <button
            onClick={() => setLayoutMode(layoutMode === "split" ? "stacked" : "split")}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            title="Chuyển bố cục chia đôi hoặc xếp dọc"
          >
            <Columns className="w-4 h-4" />
            <span>{layoutMode === "split" ? "Xếp dọc" : "Chia đôi"}</span>
          </button>

          <button
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
          >
            Nộp bài sớm
          </button>
        </div>
      </div>

      {/* Khu vực Đề PDF + Phiếu điền đáp án */}
      <div
        className={`grid gap-4 ${
          isFullscreen ? "flex-1 overflow-hidden" : ""
        } ${layoutMode === "split" ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"}`}
      >
        {/* Cột trái / trên: Khung PDF Đề thi (Google Drive) */}
        <div
          className={`${
            layoutMode === "split" ? "lg:col-span-7" : ""
          } bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 bg-slate-800 text-white flex items-center justify-between text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-400" />
              <span>ĐỀ THI PDF (GOOGLE DRIVE)</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPdfZoom((z) => Math.max(70, z - 15))}
                className="p-1.5 rounded bg-slate-700 hover:bg-slate-600"
                title="Thu nhỏ"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono font-bold">{pdfZoom}%</span>
              <button
                type="button"
                onClick={() => setPdfZoom((z) => Math.min(180, z + 15))}
                className="p-1.5 rounded bg-slate-700 hover:bg-slate-600"
                title="Phóng to"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 font-bold"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullscreen ? "Thu gọn" : "Toàn màn hình"}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 bg-slate-200 overflow-auto min-h-[460px] lg:min-h-[650px]">
            <div
              style={{
                width: `${pdfZoom}%`,
                height: "100%",
                minHeight: "650px",
                margin: "0 auto"
              }}
            >
              <iframe
                src={pdfPreviewSrc}
                title="Đề thi PDF"
                className="w-full h-full min-h-[650px] border-0"
                allow="autoplay"
              />
            </div>
          </div>
        </div>

        {/* Cột phải / dưới: Phiếu trả lời 3 phần */}
        <div
          className={`${
            layoutMode === "split" ? "lg:col-span-5" : ""
          } bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 overflow-y-auto max-h-[720px] space-y-6`}
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-extrabold text-slate-800">PHIẾU TRẢ LỜI TRẮC NGHIỆM</h3>
            <p className="text-xs text-slate-500">Em hãy chọn và điền đáp án tương ứng với từng phần của đề thi</p>
          </div>

          {/* PHẦN I: 4 LỰA CHỌN */}
          {p1.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-rose-600 uppercase border-b border-rose-200 pb-1.5">
                Phần I. Trắc nghiệm nhiều phương án lựa chọn (1 đáp án đúng)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {p1.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <span className="text-xs font-extrabold text-slate-700">Câu {q.num}:</span>
                    <div className="flex items-center gap-1.5">
                      {["A", "B", "C", "D"].map((opt) => {
                        const selected = answers[q.id] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setAnswers({ ...answers, [q.id]: opt })}
                            className={`w-8 h-8 rounded-full text-xs font-extrabold transition ${
                              selected
                                ? "bg-blue-600 text-white shadow-sm scale-105"
                                : "bg-white border border-slate-300 text-slate-700 hover:bg-blue-50"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PHẦN II: ĐÚNG / SAI (4 Ý a, b, c, d) */}
          {p2.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-rose-600 uppercase border-b border-rose-200 pb-1.5">
                Phần II. Trắc nghiệm Đúng / Sai (Mỗi ý a, b, c, d chọn Đúng hoặc Sai)
              </div>
              <div className="space-y-3">
                {p2.map((q) => {
                  const cur = answers[q.id] || {};
                  return (
                    <div key={q.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs font-extrabold text-blue-700 mb-2">Câu {q.num}:</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {["a", "b", "c", "d"].map((sub) => (
                          <div key={sub} className="bg-white p-2 rounded-lg border border-slate-200 text-center">
                            <div className="text-xs font-bold text-slate-600 mb-1.5">Ý {sub})</div>
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setAnswers({ ...answers, [q.id]: { ...cur, [sub]: "True" } })
                                }
                                className={`py-1 rounded text-[11px] font-bold transition ${
                                  cur[sub] === "True"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-100 text-slate-600 hover:bg-emerald-50"
                                }`}
                              >
                                Đúng
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAnswers({ ...answers, [q.id]: { ...cur, [sub]: "False" } })
                                }
                                className={`py-1 rounded text-[11px] font-bold transition ${
                                  cur[sub] === "False"
                                    ? "bg-rose-600 text-white"
                                    : "bg-slate-100 text-slate-600 hover:bg-rose-50"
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

          {/* PHẦN III: TRẢ LỜI NGẮN (TỐI ĐA 4 KÝ TỰ: -, chữ số, dấu thập phân) */}
          {p3.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-rose-600 uppercase border-b border-rose-200 pb-1.5">
                Phần III. Trả lời ngắn (Điền số tối đa 4 ký tự: dấu "-", chữ số, dấu thập phân)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {p3.map((q) => (
                  <div key={q.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">Câu {q.num}:</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={answers[q.id] || ""}
                      onChange={(e) => {
                        const filtered = e.target.value.replace(/[^0-9\-.,]/g, "").slice(0, 4);
                        setAnswers({ ...answers, [q.id]: filtered });
                      }}
                      placeholder="VD: -2.5"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-center font-mono font-bold text-sm text-blue-700 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            >
              Thoát phòng thi
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm shadow-md transition"
            >
              Nộp bài hoàn tất
            </button>
          </div>
        </div>
      </div>

      {/* Modal Cảnh báo / Xác nhận nộp bài */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-800">Xác nhận nộp bài thi</h3>
            {answeredCount < exam.questions.length ? (
              <p className="text-sm text-rose-600 font-medium">
                Em mới làm <strong>{answeredCount}/{exam.questions.length}</strong> câu (còn thiếu{" "}
                <strong>{exam.questions.length - answeredCount}</strong> câu). Em chắc chắn muốn nộp bài chứ?
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                Em đã hoàn thành toàn bộ {exam.questions.length} câu hỏi. Bấm Gửi bài để xem điểm và video chữa chi tiết!
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
              >
                Làm tiếp
              </button>
              <button
                onClick={() => gradeAndSubmit(false)}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
              >
                Gửi bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- MÀN HÌNH KẾT QUẢ CHI TIẾT + PDF ĐÁP ÁN + VIDEO YOUTUBE ĐÚNG TIMESTAMP + NHẬN XÉT AI ---
function StudentExamResultView({ submission, apiKey, updateState, onBackToExams }) {
  const { exam, record, breakdown } = submission;
  const [showDetail, setShowDetail] = useState(false);
  const [aiText, setAiText] = useState(record.aiFeedback || "");
  const [loadingAI, setLoadingAI] = useState(false);
  const [activeVideoModal, setActiveVideoModal] = useState(null); // { title, videoId, startSec }

  const handleRequestAI = async () => {
    setLoadingAI(true);
    const wrongTopics = [
      ...new Set(breakdown.filter((b) => b.status !== "correct").map((b) => b.topic).filter(Boolean))
    ];
    const feedback = await generateStudentAIFeedback(apiKey, record, wrongTopics);
    setAiText(feedback);
    updateState((prev) => ({
      ...prev,
      results: prev.results.map((r) => (r.id === record.id ? { ...r, aiFeedback: feedback } : r))
    }));
    setLoadingAI(false);
  };

  const answerPdfSrc = normalizeDrivePreviewUrl(exam.pdfDapAnDriveId || exam.pdfDeDriveId);

  return (
    <div className="space-y-6">
      {/* Thẻ điểm tổng */}
      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-6 sm:p-8 text-center space-y-3">
        <div className="text-lg font-extrabold text-slate-800">🎉 Nộp bài thành công!</div>
        <div className="text-sm text-slate-600">Điểm số của em:</div>
        <div className="text-5xl font-black text-rose-600">
          {record.totalScore} <span className="text-2xl text-slate-500 font-bold">/ 10</span>
        </div>
        <div className="flex flex-wrap justify-center gap-3 text-xs font-bold pt-1">
          <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
            Phần I: {record.scoreP1}đ
          </span>
          <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
            Phần II: {record.scoreP2}đ
          </span>
          <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
            Phần III: {record.scoreP3}đ
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
            Đúng: {record.correctCount} câu
          </span>
        </div>

        <div className="pt-3 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => setShowDetail(!showDetail)}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm"
          >
            {showDetail ? "Ẩn bài sửa chi tiết" : "Xem bài sửa chi tiết"}
          </button>
          <button
            onClick={onBackToExams}
            className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-sm"
          >
            Danh sách đề thi
          </button>
        </div>
      </div>

      {/* Khu vực Kết quả chi tiết */}
      {showDetail && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
            <h3 className="text-lg font-extrabold text-blue-700">KẾT QUẢ CHI TIẾT & ĐÁP ÁN</h3>
            <button
              onClick={handleRequestAI}
              disabled={loadingAI}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-900 font-extrabold text-sm shadow-sm transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loadingAI ? "AI đang phân tích bài làm..." : "✨ Nhận xét AI"}</span>
            </button>
          </div>

          {aiText && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2">
              <div className="text-sm font-extrabold text-amber-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Nhận xét & Gợi ý ôn tập từ Giáo viên AI</span>
              </div>
              <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{aiText}</div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Khung PDF Đáp án chuẩn */}
            <div className="lg:col-span-6 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-800 text-white text-xs font-bold flex items-center justify-between">
                <span>📄 KHUNG ĐÁP ÁN & LỜI GIẢI CHI TIẾT (PDF)</span>
                <a
                  href={answerPdfSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-300 hover:underline inline-flex items-center gap-1"
                >
                  <span>Mở rộng</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <iframe
                src={answerPdfSrc}
                title="Đáp án PDF"
                className="w-full h-[600px] border-0"
                allow="autoplay"
              />
            </div>

            {/* Danh sách từng câu Đúng (xanh) / Sai (đỏ) + Nút Video Timestamp */}
            <div className="lg:col-span-6 bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-2.5 max-h-[650px] overflow-y-auto">
              <div className="text-xs font-extrabold text-slate-500 uppercase pb-2 border-b border-slate-100">
                Đối chiếu đáp án từng câu (Bấm Video để xem chữa đúng giây)
              </div>
              {breakdown.map((item) => {
                const isRight = item.status === "correct";
                const isPartial = item.status === "partial";
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border-l-4 flex items-center justify-between gap-3 ${
                      isRight
                        ? "bg-emerald-50/80 border-emerald-500"
                        : isPartial
                        ? "bg-amber-50/80 border-amber-500"
                        : "bg-rose-50/80 border-rose-500"
                    }`}
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="font-extrabold text-slate-800">
                        Phần {item.part} - Câu {item.num}{" "}
                        <span className="font-normal text-slate-500">({item.topic})</span>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <span>
                          Em chọn:{" "}
                          <strong className={isRight ? "text-emerald-700" : "text-rose-700"}>
                            {item.userDisplay}
                          </strong>
                        </span>
                        <span>
                          Đáp án đúng: <strong className="text-emerald-700">{item.correctDisplay}</strong>
                        </span>
                      </div>
                    </div>

                    {exam.videoId && (
                      <button
                        onClick={() =>
                          setActiveVideoModal({
                            title: `Video chữa Phần ${item.part} - Câu ${item.num} (${formatSecondsToMMSS(
                              item.timestampSec
                            )})`,
                            videoId: exam.videoId,
                            startSec: item.timestampSec || 0
                          })
                        }
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Video</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal phát Video YouTube tại đúng Timestamp */}
      {activeVideoModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="font-bold text-sm flex items-center gap-2">
                <Youtube className="w-5 h-5 text-rose-500" />
                <span>{activeVideoModal.title}</span>
              </div>
              <button
                onClick={() => setActiveVideoModal(null)}
                className="text-slate-400 hover:text-white text-2xl leading-none"
              >
                ×
              </button>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${activeVideoModal.videoId}?start=${activeVideoModal.startSec}&autoplay=1`}
                title={activeVideoModal.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- 2.2.2 & 2.2.3. DANH SÁCH BÀI HỌC / CHUYÊN ĐỀ ---
function StudentResourceList({ title, items, onBack, onOpen }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl sm:text-2xl font-extrabold text-blue-700">{title}</h2>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 divide-y divide-slate-100">
        {items.map((item, idx) => (
          <div
            key={item.id || item.maCD || idx}
            className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-slate-50 transition"
          >
            <div>
              <div className="font-bold text-slate-800 text-sm sm:text-base">{item.title}</div>
              {item.description && <p className="text-xs text-slate-500 mt-1">{item.description}</p>}
            </div>
            <button
              onClick={() => onOpen(item)}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              <span>Vào học</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- PHÒNG HỌC BÀI / CHUYÊN ĐỀ (CHẾ ĐỘ: VIDEO | TÀI LIỆU | CHIA ĐÔI) ---
function StudentStudyRoom({ item, currentUser, updateState, showToast, onClose }) {
  const [mode, setMode] = useState("split"); // video | doc | split
  const [completed, setCompleted] = useState(false);

  const videoId = extractYouTubeId(item.videoUrl);
  const docPreviewUrl = normalizeDrivePreviewUrl(item.driveLink);

  const markComplete = () => {
    if (completed) return;
    setCompleted(true);
    updateState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, exercisesCompleted: (u.exercisesCompleted || 0) + 1 } : u
      )
    }));
    showToast("Đã ghi nhận hoàn thành bài học vào thống kê của em!");
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base sm:text-lg font-extrabold text-emerald-700">{item.title}</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setMode("video")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              mode === "video" ? "bg-rose-600 text-white border-rose-600" : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            ▶️ Video
          </button>
          <button
            onClick={() => setMode("doc")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              mode === "doc" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            📄 Tài Liệu
          </button>
          <button
            onClick={() => setMode("split")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              mode === "split" ? "bg-amber-500 text-white border-amber-500" : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            ◫ Chia đôi
          </button>
          <button
            onClick={markComplete}
            disabled={completed}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${
              completed
                ? "bg-emerald-100 text-emerald-700"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{completed ? "Đã hoàn thành" : "Hoàn thành bài"}</span>
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold"
          >
            ✕ Đóng
          </button>
        </div>
      </div>

      <div className={`grid gap-4 ${mode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
        {(mode === "video" || mode === "split") && (
          <div className="bg-black rounded-2xl overflow-hidden shadow-sm aspect-video min-h-[360px]">
            {videoId ? (
              <iframe
                src={`https://www.youtube.com/embed/${videoId}`}
                title={item.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="h-full flex items-center justify-center text-white/70 text-sm p-6">
                Bài học này chưa gắn link video YouTube.
              </div>
            )}
          </div>
        )}

        {(mode === "doc" || mode === "split") && (
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-200 min-h-[520px]">
            {docPreviewUrl ? (
              <iframe
                src={docPreviewUrl}
                title="Tài liệu PDF"
                className="w-full h-full min-h-[520px] border-0"
                allow="autoplay"
              />
            ) : (
              <div className="h-full min-h-[360px] flex items-center justify-center text-slate-400 text-sm p-6">
                Bài học này chưa đính kèm tài liệu PDF.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
