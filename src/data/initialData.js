// Dữ liệu khởi tạo chuẩn hóa từ hệ thống Google Sheets (Trường THCS Chấn Hưng)
export const INITIAL_DATA = {
  settings: {
    appTitle: "Ôn luyện vào 10 Toán 9 & KHTN",
    schoolName: "Trường THCS Chấn Hưng",
    geminiApiKey: "", // Giáo viên nhập trực tiếp trong mục Tổng quan & API trên web
    gasApiUrl: "https://script.google.com/macros/s/AKfycbwbV3B3wwsPI7ifBWVcN5aQX2qM4W4TdqLBWssOWV-cghvaTY3tU273RUw4_nGR_CPx/exec",
    driveRootFolderId: "1iWDXkW5Aynii_n0o2gKdnyGj4K5lUa6T"
  },
  // Để trống để hệ thống tải 100% tài khoản & mật khẩu bảo mật từ Google Sheets
  users: [],
  exams: [],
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
  results: []
};
