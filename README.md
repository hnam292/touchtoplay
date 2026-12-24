# Touch to Play — Experience V3

Phiên bản trò chơi trải nghiệm văn hóa Đà Nẵng, không có voucher.

1. Giải nén ZIP, tải trực tiếp toàn bộ nội dung lên thư mục gốc của repository GitHub (không tải nguyên thư mục chứa các file).
2. Trên Vercel, import repository, chọn Framework Preset: Other; Root Directory: thư mục gốc; Output Directory: `.`; để trống Build Command.
3. Giữ cấu hình Google Apps Script đã thiết lập. Trong Vercel Environment Variables, đặt `EXPERIENCE_HOOK_URL` là URL `/exec` của Apps Script và `EXPERIENCE_HOOK_SECRET` là secret riêng đã cấu hình trong Script Properties. Không commit giá trị secret lên GitHub.
4. Deploy, mở trang chủ và thử chơi. Kiểm tra `/api/experience` và xác nhận dữ liệu được ghi vào EXPERIENCE_SESSIONS và EXPERIENCE_EVENTS.

GitHub Pages chỉ phục vụ giao diện tĩnh, không chạy API chuyển tiếp Google Sheets. Dùng URL Vercel cho vận hành chính thức. Không đưa Code.gs vào repository web; phần đó được quản lý trong Apps Script.
