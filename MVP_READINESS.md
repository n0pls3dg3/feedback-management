# Kiểm tra sẵn sàng deploy — 09/11/2026

Đã bổ sung các phần còn thiếu cho nghiệm thu nhiều máy: Vercel API, Neon shared store, cookie phiên, hạn mức lưu trong database, kiểm tra workflow server và chống ghi đè bằng phiên bản. Giao diện vẫn phục vụ một cửa hàng; không thêm lại lựa chọn doanh nghiệp/ngành.

## Kết quả kiểm tra source

- Lint JavaScript / React hooks: đạt. Đổi từ oxlint native (bị chính sách Windows chặn) sang ESLint chạy JavaScript; không thay đổi chính sách hệ điều hành.
- 34 bài kiểm tra: toàn bộ đạt. 11 bài shared MVP dùng PostgreSQL thật chạy trong bộ nhớ (PGlite); không dùng mock thay cho SQL/CAS. Kiểm tra hai người dùng, ghi đồng thời, cookie sai/hết hạn, nghiệp vụ, actor, nhãn, origin, kích thước dữ liệu và rate limit.
- Smoke script: đã chạy qua HTTP thật với API và PostgreSQL trong bộ nhớ; không tạo/sửa dữ liệu vận hành.
- Build: đạt; kiểm tra 8 API entry point, includeFiles, không có credential trong frontend và không có dataset JSON tĩnh.
- Dependency audit: 0 vulnerabilities tại thời điểm rà soát. Lockfile dry-run cài lại đạt.
- Đã khóa form trong lúc lưu và chờ kết quả server trước khi đóng/clear; không báo lưu thành công từ Promise chưa hoàn tất.

## Chưa thể xác nhận trước khi bạn cấu hình cloud

- DATABASE_URL, MVP_REVIEW_PASSWORD và MVP_SESSION_SECRET chưa có trong cấu hình local được kiểm tra. GROQ_API_KEY local có cấu hình, không sao chép lên Vercel tự động.
- Chưa chạy db:setup hoặc kiểm tra trên Neon thật vì chưa có connection string. Chưa có deployment URL để thử Vercel thật.
- Đã chụp và kiểm tra 26 ảnh chức năng desktop/mobile bằng trình duyệt riêng, API thật và PostgreSQL tạm; dùng dữ liệu minh họa và một phản hồi Groq thật. Bộ ảnh nằm trong `function-capture/`. Đây không thay thế nghiệm thu Neon/Vercel và hai máy thật; các bước đó vẫn để trống trong UAT_CHECKLIST.md.

## Bàn giao

Làm theo DEPLOY_VERCEL.md: cấu hình Neon và biến môi trường, db:setup, deploy toàn bộ project, chạy smoke:deploy, rồi nghiệm thu UAT_CHECKLIST.md trên hai máy. Đây là bản MVP cho nhóm tin cậy với tài khoản/mật khẩu nghiệm thu chung, chưa phải hệ thống tài khoản và phân quyền production đầy đủ.

## Chuẩn bị bàn giao source — 09/11/2026

- Dọn file tạm, ảnh rà soát cũ, bản slide trùng, prompt không còn dùng, script đổi tên đã hoàn tất và cấu hình lint cũ.
- Giữ slide cuối tại `docs/presentations/`, gallery chức năng tại `function-capture/`; hai thư mục này không nằm trong upload Vercel.
- Bổ sung `CONTRIBUTING.md`, Node.js 24 và quy tắc Git cho file văn bản/ảnh.
- `.env.local`, ZIP và dependencies/build chỉ ở máy local; không commit credential.
