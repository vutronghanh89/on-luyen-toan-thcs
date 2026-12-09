import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  LogIn,
  LogOut,
  Play,
  Settings,
  UserCheck,
  History
} from 'lucide-react';
import ExamWorkspace from './components/ExamWorkspace.jsx';
import { callGasApi, getGasUrl, setGasUrl } from './config/apiConfig.js';
import { parsePart2Key } from './utils/scoring.js';

// Đề mẫu tích hợp sẵn khớp cấu trúc đề Toán 9 (GDPT 2018) để học sinh luyện tô OMR ngay
const SAMPLE_EXAMS = [
  {
    MaDe: 'DE1796648029146',
    TenDe: 'Toán 9 - Cuối HKI - Đề số 1 (Chuẩn cấu trúc 22 câu)',
    ChuyenDe: 'Tổng hợp Ôn thi vào 10 & Cuối HKI',
    SoCauHoi: 22,
    ThoiGianLamBai: 90,
    LinkFileDe_Drive: '',
    VideoID_Youtube: 'zUi4HCaop-o',
    part1Count: 12,
    part2Count: 4,
    part3Count: 6,
    answerKey: {
      part1: {
        1: 'C',
        2: 'B',
        3: 'A',
        4: 'A',
        5: 'C',
        6: 'A',
        7: 'D',
        8: 'B',
        9: 'B',
        10: 'D',
        11: 'C',
        12: 'D'
      },
      part2: {
        1: { a: 'S', b: 'S', c: 'Đ', d: 'Đ' },
        2: { a: 'Đ', b: 'Đ', c: 'Đ', d: 'S' },
        3: { a: 'Đ', b: 'S', c: 'Đ', d: 'Đ' },
        4: { a: 'Đ', b: 'S', c: 'S', d: 'Đ' }
      },
      part3: {
        1: '4',
        2: '41',
        3: '17',
        4: '4050',
        5: '10,7',
        6: '15'
      }
    },
    timestamps: {
      part1: {
        1: 448,
        2: 484,
        3: 517,
        4: 540,
        5: 602,
        6: 657,
        7: 710,
        8: 735,
        9: 762,
        10: 799,
        11: 905,
        12: 946
      },
      part2: { 1: 1039, 2: 1250, 3: 1643, 4: 1974 },
      part3: { 1: 2233, 2: 2802, 3: 2879, 4: 3039, 5: 3276, 6: 3315 }
    }
  },
  {
    MaDe: 'DE_OMR_PRACTICE_02',
    TenDe: 'Phiếu Luyện Tô Nhanh Dạng III (Số âm, số thập phân)',
    ChuyenDe: 'Rèn kỹ năng tô phiếu OMR tránh mất điểm oan',
    SoCauHoi: 22,
    ThoiGianLamBai: 45,
    LinkFileDe_Drive: '',
    VideoID_Youtube: '',
    part1Count: 12,
    part2Count: 4,
    part3Count: 6,
    answerKey: {
      part1: {
        1: 'A',
        2: 'D',
        3: 'B',
        4: 'C',
        5: 'A',
        6: 'B',
        7: 'C',
        8: 'D',
        9: 'A',
        10: 'B',
        11: 'C',
        12: 'D'
      },
      part2: {
        1: { a: 'Đ', b: 'S', c: 'Đ', d: 'S' },
        2: { a: 'S', b: 'Đ', c: 'Đ', d: 'S' },
        3: { a: 'Đ', b: 'Đ', c: 'S', d: 'Đ' },
        4: { a: 'S', b: 'S', c: 'Đ', d: 'Đ' }
      },
      part3: {
        1: '-2,5',
        2: '0,75',
        3: '-12',
        4: '14,8',
        5: '-0,4',
        6: '2026'
      }
    }
  }
];

const USER_STORAGE_KEY = 'on_luyen_toan_thcs_user';
const HISTORY_STORAGE_KEY = 'on_luyen_toan_thcs_history';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [usernameInput, setUsernameInput] = useState('hocsinh01');
  const [passwordInput, setPasswordInput] = useState('123456');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [exams, setExams] = useState(SAMPLE_EXAMS);
  const [activeExam, setActiveExam] = useState(null);
  const [historyList, setHistoryList] = useState(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [showApiModal, setShowApiModal] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(() => getGasUrl());
  const [syncStatus, setSyncStatus] = useState('');

  // Tải danh sách đề & đáp án từ Google Sheets (nếu đã cấu hình GAS URL)
  const loadExamsFromBackend = async () => {
    const url = getGasUrl();
    if (!url) return;
    try {
      setSyncStatus('Đang đồng bộ đề từ Google Sheets...');
      const data = await callGasApi('getExamList');
      if (data?.ok && Array.isArray(data.exams) && data.exams.length > 0) {
        const mapped = data.exams.map((item) => {
          const answerKey = { part1: {}, part2: {}, part3: {} };
          const timestamps = { part1: {}, part2: {}, part3: {} };
          (item.answers || []).forEach((ans) => {
            const phan = String(ans.Phan || '').toLowerCase();
            const qNum = Number(ans.CauSo);
            if (phan.includes('1') || phan.endsWith('i')) {
              answerKey.part1[qNum] = String(ans.DapAnDung || '').trim().toUpperCase();
              if (ans.MocThoiGianGiay) timestamps.part1[qNum] = Number(ans.MocThoiGianGiay);
            } else if (phan.includes('2') || phan.endsWith('ii')) {
              answerKey.part2[qNum] = parsePart2Key(ans.DapAnDung);
              if (ans.MocThoiGianGiay) timestamps.part2[qNum] = Number(ans.MocThoiGianGiay);
            } else if (phan.includes('3') || phan.endsWith('iii')) {
              answerKey.part3[qNum] = String(ans.DapAnDung || '').trim();
              if (ans.MocThoiGianGiay) timestamps.part3[qNum] = Number(ans.MocThoiGianGiay);
            }
          });

          return {
            ...item,
            part1Count: Object.keys(answerKey.part1).length || 12,
            part2Count: Object.keys(answerKey.part2).length || 4,
            part3Count: Object.keys(answerKey.part3).length || 6,
            answerKey,
            timestamps
          };
        });
        setExams(mapped);
        setSyncStatus(`Đã đồng bộ ${mapped.length} đề từ Google Sheets.`);
      } else {
        setSyncStatus('');
      }
    } catch {
      setSyncStatus('Đang dùng bộ đề mẫu tích hợp sẵn.');
    }
  };

  useEffect(() => {
    if (user) {
      loadExamsFromBackend();
    }
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    const u = usernameInput.trim();
    const p = passwordInput.trim();

    try {
      const gasUrl = getGasUrl();
      if (gasUrl) {
        const res = await callGasApi('login', { username: u, password: p });
        if (res?.ok && res.user) {
          setUser(res.user);
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
          setIsLoggingIn(false);
          return;
        }
      }

      // Tài khoản cục bộ mặc định khớp với sheet TaiKhoanHocSinh
      if (u === 'admin' && p === '123456') {
        const adminUser = {
          ID: 'TK001',
          Username: 'admin',
          HoTen: 'Thầy Vũ Trọng Hanh',
          VaiTro: 'ADMIN',
          Lop: 'GV Toán - KHTN',
          Truong: 'THCS Chấn Hưng'
        };
        setUser(adminUser);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(adminUser));
      } else if (u && p === '123456') {
        const stuUser = {
          ID: 'TK002',
          Username: u,
          HoTen: u === 'hocsinh01' ? 'Nguyễn Văn B' : `Học sinh (${u})`,
          VaiTro: 'STUDENT',
          Lop: '9A4',
          Truong: 'THCS Chấn Hưng'
        };
        setUser(stuUser);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(stuUser));
      } else {
        setLoginError('Sai tên đăng nhập hoặc mật khẩu (mặc định: hocsinh01 / 123456).');
      }
    } catch {
      setLoginError('Không thể kết nối máy chủ, vui lòng kiểm tra lại.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setActiveExam(null);
    localStorage.removeItem(USER_STORAGE_KEY);
  };

  const handleSaveGasUrl = () => {
    setGasUrl(gasUrlInput);
    setShowApiModal(false);
    loadExamsFromBackend();
  };

  const handleRecordSubmitted = (record) => {
    const next = [record, ...historyList].slice(0, 30);
    setHistoryList(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Nếu đang mở một đề thi -> hiển thị màn hình phòng thi + Phiếu tô OMR
  if (user && activeExam) {
    return (
      <ExamWorkspace
        exam={activeExam}
        student={user}
        onBack={() => setActiveExam(null)}
        onExamSubmitted={handleRecordSubmitted}
      />
    );
  }

  // Màn hình đăng nhập
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
          <div className="bg-indigo-600 px-6 py-5 text-white">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-8 h-8 text-amber-300" />
              <div>
                <h1 className="text-lg font-extrabold tracking-tight">
                  ÔN LUYỆN TOÁN THCS
                </h1>
                <p className="text-xs text-indigo-100">
                  Hệ thống luyện đề & rèn kỹ năng tô phiếu OMR (GDPT 2018)
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Tên đăng nhập
              </label>
              <input
                type="text"
                required
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="VD: hocsinh01 hoặc admin"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Mật khẩu
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {loginError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow transition"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoggingIn ? 'Đang đăng nhập...' : 'Vào phòng ôn luyện'}</span>
            </button>

            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Tài khoản thử: hocsinh01 / 123456</span>
              <button
                type="button"
                onClick={() => setShowApiModal(true)}
                className="text-indigo-600 font-semibold hover:underline"
              >
                Cấu hình Google Sheets
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Màn hình danh sách đề luyện thi
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-3 shadow">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-7 h-7 text-amber-400" />
            <div>
              <h1 className="text-base font-extrabold">
                Hệ Thống Ôn Luyện Toán THCS
              </h1>
              <p className="text-[11px] text-slate-300">
                Trường THCS Chấn Hưng • Luyện đề & Phiếu tô trắc nghiệm OMR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-xs">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              <span className="font-bold">{user.HoTen}</span>
              <span className="text-slate-400">({user.Lop})</span>
            </div>

            <button
              type="button"
              onClick={() => setShowApiModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold transition"
            >
              <Settings className="w-3.5 h-3.5 text-amber-300" />
              <span>Cấu hình API</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-xs font-semibold transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {syncStatus && (
          <div className="px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-medium text-indigo-800 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>{syncStatus}</span>
          </div>
        )}

        {/* Danh sách đề thi */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              <span>Danh sách đề ôn luyện (Giao diện Phiếu tô OMR)</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {exams.map((ex) => (
              <div
                key={ex.MaDe}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700">
                      {ex.ChuyenDe || 'Toán 9 - GDPT 2018'}
                    </span>
                    <span className="text-xs font-mono text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {ex.ThoiGianLamBai}p
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-sm sm:text-base mb-2">
                    {ex.TenDe}
                  </h3>

                  <div className="text-xs text-slate-600 space-y-1 mb-4">
                    <p>• Phần I: 12 câu nhiều lựa chọn (3,0 điểm)</p>
                    <p>• Phần II: 4 câu Đúng / Sai (4,0 điểm)</p>
                    <p>• Phần III: 6 câu trả lời ngắn - Phiếu tô 4 cột (3,0 điểm)</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveExam(ex)}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <Play className="w-4 h-4" />
                  <span>Mở phiếu tô & Làm bài</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Lịch sử làm bài gần đây */}
        {historyList.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-emerald-600" />
              <span>Kết quả luyện tập gần đây</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-3">Đề thi</th>
                    <th className="py-2 px-2 text-center">Phần I</th>
                    <th className="py-2 px-2 text-center">Phần II</th>
                    <th className="py-2 px-2 text-center">Phần III</th>
                    <th className="py-2 px-2 text-center">Tổng điểm</th>
                    <th className="py-2 pl-2 text-right">Thời điểm nộp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyList.map((item) => (
                    <tr key={item.MaKetQua}>
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {item.TenDe}
                      </td>
                      <td className="py-2 px-2 text-center font-mono">
                        {Number(item.DiemPhanI).toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center font-mono">
                        {Number(item.DiemPhanII).toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center font-mono">
                        {Number(item.DiemPhanIII).toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-extrabold text-emerald-700">
                        {Number(item.TongDiem).toFixed(2)}
                      </td>
                      <td className="py-2 pl-2 text-right text-slate-500">
                        {item.ThoiDiemNop}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Modal cấu hình URL Google Apps Script */}
      {showApiModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Kết nối Google Apps Script (HeThongThiTracNghiem)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Dán đường dẫn Web App URL của Google Apps Script (đuôi{' '}
              <code className="bg-slate-100 px-1 rounded">/exec</code>) để đồng bộ
              tự động danh sách đề, đáp án chuẩn và lưu kết quả thi của học sinh vào
              Google Sheets.
            </p>
            <input
              type="url"
              value={gasUrlInput}
              onChange={(e) => setGasUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono focus:border-indigo-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApiModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleSaveGasUrl}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Lưu & Đồng bộ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
