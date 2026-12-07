# Hệ Thống Ôn Luyện Toán & KHTN THCS (GitHub + Google Drive + YouTube + Gemini AI)

Ứng dụng web ôn luyện và thi trực tuyến được chuyển đổi và nâng cấp toàn diện từ hệ thống Google Apps Script sang kiến trúc **Static Web App (React + Vite + Tailwind CSS)** chạy miễn phí, tốc độ cao trên **GitHub + Cloudflare Pages / GitHub Pages**.

## Tính năng nổi bật
1. **Hiển thị Đề thi & Đáp án PDF từ Google Drive chuẩn 100% công thức Toán**:
   - Không còn lỗi vỡ ký hiệu phân số, căn thức, hình học hay chờ tải đề lâu.
   - Hỗ trợ **Phóng to / Thu nhỏ / Toàn màn hình** khung PDF đề thi ngay trên màn hình làm bài.
2. **Phiếu trả lời điện tử 3 phần chuẩn cấu trúc thi mới**:
   - **Phần I**: Trắc nghiệm nhiều phương án lựa chọn (A, B, C, D) — 0,25 điểm/câu.
   - **Phần II**: Trắc nghiệm Đúng / Sai (4 ý `a, b, c, d` mỗi câu) — chấm lũy tiến chuẩn (1 ý: 0,1đ; 2 ý: 0,25đ; 3 ý: 0,5đ; 4 ý: 1,0đ).
   - **Phần III**: Trả lời ngắn (điền số tối đa 4 ký tự: dấu `-`, chữ số, dấu thập phân `.` hoặc `,`) — 0,5 điểm/câu.
3. **Tích hợp Video chữa bài YouTube theo từng câu (Timestamp AI)**:
   - Giáo viên chỉ cần dán đoạn mô tả mốc thời gian từ YouTube, **Gemini AI** tự động tách chuẩn xác từng giây cho từng câu thuộc Phần I, II, III.
   - Khi học sinh bấm nút **Video** ở bất kỳ câu nào trong trang Kết quả, trình phát YouTube mở ngay tại đúng giây chữa câu đó.
4. **Quản lý Học sinh & Thống kê chi tiết**:
   - Theo dõi đầy đủ: Thời gian tạo tài khoản, Thời gian vào web gần nhất & tổng thời gian học, Số bài tập đã làm, Số đề đã làm.

## Cách đưa lên GitHub & Cloudflare Pages (Miễn phí trọn đời)
1. Tạo một Repository mới trên GitHub (ví dụ: `on-luyen-toan-thcs`).
2. Tải toàn bộ thư mục dự án này lên Repository đó.
3. Truy cập **Cloudflare Pages** -> **Create a project** -> **Connect to Git** -> chọn Repository `on-luyen-toan-thcs`.
4. Cấu hình Build:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
5. Bấm **Save and Deploy** là hoàn tất!

## Tài khoản mặc định để kiểm thử
- **Giáo viên (Admin)**: `admin` / `123456`
- **Học sinh**: `hocsinh01` / `123456`
