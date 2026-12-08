# Hướng dẫn cập nhật Web Ôn Luyện Toán THCS (Giao diện Phiếu Tô OMR)

## 1. Tính năng mới đã tích hợp
- **Phiếu trả lời trắc nghiệm trực quan (`src/components/OmrAnswerSheet.jsx`):**
  - **Phần I (Câu 1 – 12):** Bảng tô tròn A, B, C, D chia 2 cột như phiếu giấy thực tế (0,25 điểm/câu).
  - **Phần II (Câu 1 – 4):** Bảng chọn Đúng (Đ) / Sai (S) từng ý a, b, c, d; chấm điểm lũy tiến theo Công văn 7991/BGDĐT-GDTrH (`0,1` – `0,25` – `0,5` – `1,0` điểm).
  - **Phần III (Câu 1 – 6):** Lưới tô 4 cột × 12 hàng (`-`, `,`, `0` đến `9`) đồng bộ 2 chiều với ô nhập nhanh; tự động hiển thị **"Máy đọc được"** và cảnh báo lỗi đặt nhầm dấu `-`, dấu `,` hoặc bỏ trống ô giữa.
- **Phòng thi chia đôi (`src/components/ExamWorkspace.jsx`):**
  - Cột trái hiển thị đề PDF từ Google Drive và tự động mở khóa video YouTube chữa từng câu theo đúng mốc giây sau khi nộp bài.

## 2. Cách đưa lên GitHub & Cloudflare Pages
1. Giải nén tệp `on-luyen-toan-thcs-omr.zip`.
2. Đưa toàn bộ thư mục và tệp (`package.json`, `index.html`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `src/...`) lên repository GitHub của thầy.
3. Cloudflare Pages sẽ tự động chạy `npm run build` (thư mục xuất `dist`) và cập nhật trang web sau khoảng 1 phút.
