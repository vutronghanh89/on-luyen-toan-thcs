# Hệ Thống Ôn Luyện Toán & KHTN THCS (Phiên bản 3.0)
## Tích hợp GitHub + Google Drive API + Google Sheets + YouTube Timestamp + Gemini AI

### Điểm nâng cấp chính ở phiên bản 3.0:
1. **API Google Drive & Google Sheets tự động (`backend_google_sheets/Code.gs`)**:
   - Khi giáo viên chọn tệp **Đề thi** và **Đáp án** (`.pdf` hoặc `.docx`) từ giao diện web và bấm **Lưu & Tải lên**, hệ thống tự động tạo thư mục con trên Google Drive, lưu tệp (tự chuyển `.docx` sang `.pdf` để hiển thị sắc nét), bật quyền xem công khai cho học sinh và **tự động ghi đường dẫn Drive + danh sách đáp án vào Google Sheet** (`DanhSachDe` và `DapAnChuan`).
2. **Hai chế độ tạo đáp án linh hoạt**:
   - **🤖 Tự động (Gemini AI đọc bảng đáp án)**: AI tự động đọc trực tiếp file PDF / ảnh chụp bảng đáp án để trích xuất toàn bộ đáp án Phần I (A/B/C/D), Phần II (Đúng/Sai 4 ý a, b, c, d), Phần III (Trả lời ngắn) và lưu vào Google Sheet.
   - **✍️ Thủ công**: Giáo viên tự chọn/nhập đáp án trực tiếp trên lưới 3 phần hoặc chỉnh sửa lại sau khi AI đọc tự động.

### Cập nhật phiên bản 4.2:
- **Tab `ChuyenDe` tự động trên Google Sheets**: Lưu trữ đầy đủ 9 trường (`MaCD`, `TenChuyenDe`, `MoTa`, `LinkVideo_Youtube`, `LinkTaiLieu_Drive`, `ThuMucDrive_URL`, `TenFileTaiLieu`, `NgayTao`, `TrangThai`), đồng bộ 2 chiều giữa Web App và Google Sheet.
- **Tải trực tiếp tài liệu Chuyên đề (`.pdf` / `.docx`) lên Google Drive**: Tự động tạo thư mục `ChuyenDe - TaiLieu`, chuyển `.docx` sang `.pdf` xem trực tiếp, hỗ trợ chỉnh sửa/thay thế file và dọn rác tự động trên Drive.
