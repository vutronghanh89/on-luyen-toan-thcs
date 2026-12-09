# Hệ thống Ôn luyện & Thi Trắc nghiệm Trực tuyến (GDPT 2018)

Ứng dụng web luyện thi trắc nghiệm trực tuyến tích hợp **Phiếu tô trắc nghiệm OMR chuẩn Bộ GD&ĐT**, tự động lưu trữ Google Drive + Google Sheets và bóc tách đáp án / nhận xét học sinh bằng Gemini AI.

## Tính năng chính
- **Phiếu tô trắc nghiệm OMR 3 phần (`OpticalAnswerSheet.jsx`)**:
  - **Phần I**: Tô tròn A, B, C, D trực quan (bấm lại để tẩy).
  - **Phần II**: Bảng tô Đúng / Sai cho từng ý `a)`, `b)`, `c)`, `d)` chấm điểm lũy tiến theo Công văn 7991/BGDĐT-GDTrH.
  - **Phần III**: Lưới tô OMR 4 cột (`-`, `,`, `0`–`9`) đồng bộ 2 chiều với ô nhập nhanh.
  - **Kiểm tra & Cảnh báo thông minh trước khi nộp bài**: Phát hiện câu/ý bỏ trống và cảnh báo lỗi tô sai quy cách ở Phần III (tô cách quãng, tô lệch sang phải bỏ trống cột 1, dấu `-` hoặc `,` đặt sai vị trí).
- **Đồng bộ Google Sheets & Google Drive**: Tự động nạp danh sách tài khoản học sinh, đề thi, chuyên đề và lưu điểm thi.
- **Video chữa từng câu & Nhận xét AI**: Bấm xem video YouTube nhảy đúng mốc giây của từng câu làm sai.

## Hướng dẫn chạy & triển khai
```bash
npm install
npm run dev
```
Đưa toàn bộ mã nguồn lên GitHub và kết nối với **Cloudflare Pages** (`Build command: npm run build`, `Output directory: dist`).
