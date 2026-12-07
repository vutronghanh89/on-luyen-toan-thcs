// Dữ liệu khởi tạo chuẩn hóa từ hệ thống Google Sheets cũ (Trường THCS Chấn Hưng)
export const INITIAL_DATA = {
  settings: {
    appTitle: "Ôn luyện vào 10 Toán 9 & KHTN",
    schoolName: "Trường THCS Chấn Hưng",
    geminiApiKey: "", // Giáo viên nhập trong Cài đặt Admin (lưu an toàn trên trình duyệt)
    gasApiUrl: "",    // URL Web App Google Apps Script để đồng bộ đa thiết bị (tùy chọn)
    driveRootFolderId: "1VfZjkzlqgpmdVrEOpsheLjICUp8mBn8Y"
  },
  users: [
    {
      id: "TK001",
      username: "admin",
      password: "123456",
      role: "ADMIN",
      fullName: "Thầy Vũ Trọng Hanh",
      studentClass: "GV Toán - KHTN",
      school: "THCS Chấn Hưng",
      email: "vutronghanh89@gmail.com",
      phone: "0328634383",
      status: "Hoạt động",
      createdAt: "12/07/2026 08:00",
      lastLoginAt: "07/12/2026 18:00",
      totalTimeMinutes: 420,
      exercisesCompleted: 0,
      examsCompleted: 0
    },
    {
      id: "TK002",
      username: "hocsinh01",
      password: "123456",
      role: "STUDENT",
      fullName: "Nguyễn Văn B",
      studentClass: "9A4",
      school: "THCS Chấn Hưng",
      email: "",
      phone: "",
      status: "Hoạt động",
      createdAt: "12/07/2026 09:15",
      lastLoginAt: "07/12/2026 17:45",
      totalTimeMinutes: 145,
      exercisesCompleted: 4,
      examsCompleted: 2
    },
    {
      id: "STU_1783845285451",
      username: "hocsinh02",
      password: "123456",
      role: "STUDENT",
      fullName: "Nguyễn Văn A",
      studentClass: "9A4",
      school: "THCS Chấn Hưng",
      email: "",
      phone: "0328634383",
      status: "Hoạt động",
      createdAt: "12/07/2026 10:00",
      lastLoginAt: "06/12/2026 20:10",
      totalTimeMinutes: 98,
      exercisesCompleted: 3,
      examsCompleted: 1
    },
    {
      id: "STU_1783845828676",
      username: "hocsinh03",
      password: "123456",
      role: "STUDENT",
      fullName: "Vũ Văn B",
      studentClass: "8A3",
      school: "THCS Chấn Hưng",
      email: "",
      phone: "",
      status: "Hoạt động",
      createdAt: "12/07/2026 10:20",
      lastLoginAt: "05/12/2026 19:30",
      totalTimeMinutes: 64,
      exercisesCompleted: 2,
      examsCompleted: 1
    },
    {
      id: "STU_1784040229977",
      username: "hocsinh04",
      password: "123456",
      role: "STUDENT",
      fullName: "Vũ Trọng Trường",
      studentClass: "7A1",
      school: "THCS Chấn Hưng",
      email: "",
      phone: "",
      status: "Hoạt động",
      createdAt: "14/07/2026 14:05",
      lastLoginAt: "04/12/2026 21:00",
      totalTimeMinutes: 52,
      exercisesCompleted: 1,
      examsCompleted: 0
    }
  ],
  exams: [
    {
      maDe: "DE1789722074906",
      tenDe: "Đề số 1 - Tuyển sinh vào 10 Sở Hải Phòng (2025-2026)",
      chuyenDe: "Tổng hợp Ôn thi vào 10",
      thoiGian: 90,
      ngayTao: "18/09/2026",
      trangThai: "Đã tạo xong",
      videoId: "7JJ20IGIdhI",
      videoDesc: `1:48 Phần I: Câu 1 (Hình học - Góc với đường tròn)
2:48 Phần I: Câu 2 (Hình học - Quay hình chữ nhật tạo hình trụ)
3:49 Phần I: Câu 3 (Hình học - Vị trí tương đối của hai đường tròn)
6:18 Phần I: Câu 4 (Thống kê - Mức độ hài lòng)
7:19 Phần I: Câu 5 (Đại số - Rút gọn biểu thức căn bậc 3)
7:52 Phần I: Câu 6 (Hình học - Phép quay ngũ giác đều)
9:37 Phần I: Câu 7 (Hình học - Tâm đường tròn ngoại tiếp tam giác vuông)
9:51 Phần I: Câu 8 (Đại số - Giải hệ phương trình bậc nhất hai ẩn)
10:48 Phần I: Câu 9 (Đại số - Nhận biết hệ phương trình bậc nhất hai ẩn)
11:16 Phần I: Câu 10 (Đại số - Tính giá trị biểu thức căn thức)
11:32 Phần I: Câu 11 (Đại số - Đồ thị hàm số và điểm đối xứng)
13:17 Phần I: Câu 12 (Xác suất - Lấy bi ngẫu nhiên)
15:45 Phần II: Câu 1 (Đại số - Rút gọn biểu thức và tìm x nguyên)
22:31 Phần II: Câu 2 (Thống kê & Xác suất - Số ngày nghỉ học)
30:44 Phần II: Câu 3 (Hình học - Tiếp tuyến và diện tích hình phẳng)
41:11 Phần II: Câu 4 (Đại số - Phương trình bậc hai chứa tham số m)
49:05 Phần III: Câu 1 (Hình học không gian - Độ dài đường sinh hình nón)
52:54 Phần III: Câu 2 (Đại số - Bài toán thực tế cổng hầm lò Parabol)
1:07:42 Phần III: Câu 3 (Đại số - Tìm nghiệm hệ phương trình)
1:09:45 Phần III: Câu 4 (Xác suất - Gieo xúc sắc hai lần liên tiếp)
1:20:09 Phần III: Câu 5 (Hình học - Bài toán thực tế tàu vận chuyển trên biển)
1:37:49 Phần III: Câu 6 (Đại số - Bài toán thực tế điểm số thi tuyển dụng)`,
      pdfDeDriveId: "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      pdfDapAnDriveId: "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      questions: [
        // PHẦN I: 12 câu trắc nghiệm 4 lựa chọn
        { id: "P1_C1", part: 1, num: 1, topic: "Góc với đường tròn", answer: "A", timestampSec: 108 },
        { id: "P1_C2", part: 1, num: 2, topic: "Hình trụ", answer: "B", timestampSec: 168 },
        { id: "P1_C3", part: 1, num: 3, topic: "Vị trí tương đối hai đường tròn", answer: "D", timestampSec: 229 },
        { id: "P1_C4", part: 1, num: 4, topic: "Thống kê", answer: "C", timestampSec: 378 },
        { id: "P1_C5", part: 1, num: 5, topic: "Căn thức bậc ba", answer: "C", timestampSec: 439 },
        { id: "P1_C6", part: 1, num: 6, topic: "Phép quay", answer: "C", timestampSec: 472 },
        { id: "P1_C7", part: 1, num: 7, topic: "Đường tròn ngoại tiếp", answer: "A", timestampSec: 577 },
        { id: "P1_C8", part: 1, num: 8, topic: "Hệ phương trình bậc nhất hai ẩn", answer: "B", timestampSec: 591 },
        { id: "P1_C9", part: 1, num: 9, topic: "Hệ phương trình bậc nhất hai ẩn", answer: "D", timestampSec: 648 },
        { id: "P1_C10", part: 1, num: 10, topic: "Căn thức bậc hai", answer: "A", timestampSec: 676 },
        { id: "P1_C11", part: 1, num: 11, topic: "Hàm số y = ax^2", answer: "C", timestampSec: 692 },
        { id: "P1_C12", part: 1, num: 12, topic: "Xác suất", answer: "B", timestampSec: 797 },
        // PHẦN II: 4 câu Đúng/Sai
        { id: "P2_C1", part: 2, num: 1, topic: "Rút gọn biểu thức chứa căn", answer: { a: "True", b: "False", c: "True", d: "True" }, timestampSec: 945 },
        { id: "P2_C2", part: 2, num: 2, topic: "Thống kê & Xác suất", answer: { a: "True", b: "True", c: "False", d: "True" }, timestampSec: 1351 },
        { id: "P2_C3", part: 2, num: 3, topic: "Đường tròn & Tiếp tuyến", answer: { a: "True", b: "False", c: "True", d: "False" }, timestampSec: 1844 },
        { id: "P2_C4", part: 2, num: 4, topic: "Phương trình bậc hai & Vi-ét", answer: { a: "True", b: "True", c: "False", d: "True" }, timestampSec: 2471 },
        // PHẦN III: 6 câu Trả lời ngắn
        { id: "P3_C1", part: 3, num: 1, topic: "Hình nón", answer: "13", timestampSec: 2945 },
        { id: "P3_C2", part: 3, num: 2, topic: "Ứng dụng Parabol", answer: "4.5", timestampSec: 3174 },
        { id: "P3_C3", part: 3, num: 3, topic: "Hệ phương trình", answer: "-2", timestampSec: 4062 },
        { id: "P3_C4", part: 3, num: 4, topic: "Xác suất gieo xúc xắc", answer: "0.25", timestampSec: 4185 },
        { id: "P3_C5", part: 3, num: 5, topic: "Tỉ số lượng giác thực tế", answer: "46", timestampSec: 4809 },
        { id: "P3_C6", part: 3, num: 6, topic: "Giải bài toán bằng cách lập PT", answer: "85", timestampSec: 5869 }
      ]
    },
    {
      maDe: "DE1790220163693",
      tenDe: "Đề số 2 - Ôn luyện vào 10 Hải Phòng (2026-2027)",
      chuyenDe: "Tổng hợp Ôn thi vào 10",
      thoiGian: 90,
      ngayTao: "24/09/2026",
      trangThai: "Đã tạo xong",
      videoId: "7JJ20IGIdhI",
      videoDesc: "0:00 Phần I: Câu 1\n5:15 Phần II: Câu 1\n15:30 Phần III: Câu 1",
      pdfDeDriveId: "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      pdfDapAnDriveId: "1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs",
      questions: [
        { id: "D2_P1_1", part: 1, num: 1, topic: "Đại số", answer: "C", timestampSec: 0 },
        { id: "D2_P1_2", part: 1, num: 2, topic: "Hình học", answer: "B", timestampSec: 120 },
        { id: "D2_P2_1", part: 2, num: 1, topic: "Hàm số & Đồ thị", answer: { a: "True", b: "False", c: "True", d: "False" }, timestampSec: 315 },
        { id: "D2_P3_1", part: 3, num: 1, topic: "Hình học thực tế", answer: "12.5", timestampSec: 930 }
      ]
    }
  ],
  lessons: [
    {
      id: "BH001",
      title: "Bài 2: Phương Trình Và Hệ Phương Trình Bậc Nhất 2 Ẩn",
      videoUrl: "https://www.youtube.com/watch?v=Vwu1ULHjduc",
      driveLink: "https://drive.google.com/file/d/1t0PNzcw_8HuWyUy1eRtjm4q/preview",
      hasFile: true,
      createdAt: "20/09/2026"
    },
    {
      id: "BH002",
      title: "Bài 3: Giải Bài Toán Bằng Cách Lập Hệ Phương Trình",
      videoUrl: "https://www.youtube.com/watch?v=Vwu1ULHjduc",
      driveLink: "",
      hasFile: false,
      createdAt: "22/09/2026"
    },
    {
      id: "BH003",
      title: "Bài 4: Phương Trình Quy Về Phương Trình Bậc Nhất 1 Ẩn",
      videoUrl: "https://www.youtube.com/watch?v=Vwu1ULHjduc",
      driveLink: "",
      hasFile: false,
      createdAt: "25/09/2026"
    },
    {
      id: "BH004",
      title: "Bài 5: Bất Đẳng Thức Và Tính Chất",
      videoUrl: "https://www.youtube.com/watch?v=Vwu1ULHjduc",
      driveLink: "",
      hasFile: false,
      createdAt: "28/09/2026"
    }
  ],
  topics: [
    {
      maCD: "CD1790218314577",
      title: "1. Lấy Gốc Cấp Tốc Hình Học Thi Tuyển Sinh 10",
      description: "Hệ thống hóa toàn bộ kiến thức góc với đường tròn, tứ giác nội tiếp và bài toán tiếp tuyến.",
      videoUrl: "https://www.youtube.com/watch?v=7JJ20IGIdhI",
      driveLink: "https://drive.google.com/file/d/1_xnhs2dT3NGIp1BaJLr8YF9X7BncdFPAtrczDiQ0rzs/preview",
      hasFile: false
    },
    {
      maCD: "CD1790219792585",
      title: "2. Chuyên đề hệ phương trình bậc nhất hai ẩn và giải bài toán bằng cách lập hệ phương trình",
      description: "Phân dạng bài tập chuyển động, năng suất, phần trăm và tỉ số.",
      videoUrl: "https://www.youtube.com/watch?v=Vwu1ULHjduc",
      driveLink: "https://drive.google.com/file/d/1t0PNzcw_8HuWyUy1eRtjm4q/preview",
      hasFile: true
    }
  ],
  results: [
    {
      id: "KQ_SAMPLE_01",
      studentId: "TK002",
      studentName: "Nguyễn Văn B",
      maDe: "DE1789722074906",
      tenDe: "Đề số 1 - Tuyển sinh vào 10 Sở Hải Phòng (2025-2026)",
      totalScore: 7.75,
      scoreP1: 2.75,
      scoreP2: 3.0,
      scoreP3: 2.0,
      correctCount: 16,
      wrongCount: 6,
      durationMinutes: 68,
      submittedAt: "06/12/2026 20:30",
      aiFeedback: "Em nắm rất vững các câu hỏi nhận biết và thông hiểu ở Phần I (đạt 2,75/3,0 điểm). Tuy nhiên ở Phần III (Trả lời ngắn), em cần rèn thêm dạng toán thực tế ứng dụng Parabol và tỉ số lượng giác. Hãy bấm nút Video ở từng câu sai để xem lại cách trình bày chuẩn nhé!"
    }
  ]
};
