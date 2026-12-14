# Chỉnh sửa và bàn giao

## Chạy lần đầu

Cài Node.js 24.x (xem `.nvmrc`), clone repository rồi chạy trong thư mục chứa `package.json`:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Chỉ copy file mẫu khi chưa có `.env.local`; giữ khóa của bạn ở local. Mở http://localhost:5173/. Mặc định `VITE_DATA_MODE=local`: dữ liệu thử nằm trên từng trình duyệt, đăng nhập `admin / 123456`. Các username `coordinator`, `staff`, `reviewer` dùng cùng mật khẩu local. Không cần database hoặc khóa AI để chỉnh UI và chạy test; phân tích AI thật cần `GROQ_API_KEY` phía server.

Để thử dữ liệu chung, đặt `VITE_DATA_MODE=shared`, cấu hình Neon và các biến server theo [DEPLOY_VERCEL.md](DEPLOY_VERCEL.md), chạy `npm run db:setup` rồi khởi động lại dev server. Dùng database thử riêng. Production luôn dùng shared mode; `npm run preview` cũng cần cấu hình server.

## Tìm phần code

| Thư mục / file | Vai trò |
| --- | --- |
| `src/components/admin-dashboard/feedback/` | Hộp thư, form tiếp nhận, báo cáo và xử lý hồ sơ |
| `src/components/admin-dashboard/ai/` | Intro và hội thoại phân tích AI |
| `src/components/admin-dashboard/training/` | Kho dữ liệu, gán nhãn và xuất JSONL |
| `src/components/admin-dashboard/` | Layout, sidebar và đăng nhập |
| `src/styles/` | Giao diện từng phân hệ |
| `src/utils/` | Nghiệp vụ, dữ liệu, API client và đồng bộ |
| `server/` | Xác thực, PostgreSQL, validation, rate limit và Groq |
| `api/` | Entry point Vercel Functions |
| `config/ai/system-prompt-store.txt` | Prompt duy nhất cho một cửa hàng |
| `src/data/onlineReviews.json` | Dataset nguồn; không phải feedback vận hành |
| `tests/` | Kiểm tra nghiệp vụ, API và lưu trữ dùng chung |
| `scripts/` | Cấu hình, database, build checks và smoke test |
| `function-capture/` | Gallery và 26 ảnh minh họa chức năng |
| `docs/presentations/` | Slide trình bày đã hoàn tất |

Mỗi website phục vụ một cửa hàng. Giữ luồng vận hành và dataset huấn luyện độc lập. Khi sửa nghiệp vụ lưu hồ sơ, kiểm tra cả validation phía server và giao diện; giữ xử lý xung đột 409, không ghi đè dữ liệu cũ.

## Trước khi gửi thay đổi

```powershell
git pull --ff-only
git switch -c ten-nhanh-cua-ban
# Chỉnh sửa rồi kiểm tra:
npm run verify
git add <cac-file-da-sua>
git commit -m "Mo ta thay doi"
git push -u origin HEAD
```

Tạo pull request để review. `verify` chạy lint, 34 test và build; không gọi Groq hoặc ghi database cloud. GitHub Actions chạy lại khi push/PR. `npm run test:groq` gọi API thật và dùng hạn mức, chỉ chạy khi cần.

Không commit `.env.local`, credential, dữ liệu khách hàng xuất ra, `node_modules`, `dist` hoặc bản ZIP. Repo mới không tự cấp quyền cho teammate: chủ repo thêm họ trong Settings → Collaborators. Cấu hình môi trường local và Vercel riêng theo hướng dẫn deploy.
