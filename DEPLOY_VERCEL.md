# Deploy MVP nghiệm thu lên Vercel

Bản này phục vụ một cửa hàng trên mỗi website. Frontend React/Vite và 8 API Node.js chạy trên Vercel; Neon Postgres giữ feedback, hồ sơ, lịch sử và nhãn dùng chung giữa các máy. Production build luôn dùng API, không dùng localStorage làm dữ liệu vận hành.

## 1. Tạo database cho bản nghiệm thu

Tạo một Neon Postgres database/branch riêng cho cửa hàng và lấy connection string `DATABASE_URL`. Có thể dùng Neon qua Vercel Marketplace hoặc Neon Console. Không dùng chung database này với một cửa hàng khác.

Bổ sung vào `.env.local` hiện có; không ghi đè khóa Groq đang có trong file:

```dotenv
DATABASE_URL=postgresql://...connection-string-tu-neon...
MVP_REVIEW_PASSWORD=...mat-khau-nghiem-thu-toi-thieu-12-ky-tu...
MVP_SESSION_SECRET=...chuoi-ngau-nhien-toi-thieu-32-ky-tu...
GROQ_API_KEY=...khoa-groq...
GROQ_MODEL=openai/gpt-oss-20b
```

Tạo chuỗi ngẫu nhiên cho session trên máy của bạn:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Chạy từ thư mục project chứa `package.json`:

```powershell
npm ci
npm run db:setup
npm run verify
```

`db:setup` chỉ tạo bảng và khởi tạo hai kho trống khi chưa có; không xóa feedback, hồ sơ hoặc nhãn đã lưu. Lệnh cần `DATABASE_URL` thật và mạng tới Neon. `verify` chạy lint, toàn bộ test, build và kiểm tra bundle; dùng PostgreSQL trong bộ nhớ cho test, không ghi lên database thật và không gọi Groq.

## 2. Cấu hình Vercel

Tạo Vercel project từ repository của thư mục này, hoặc dùng CLI nếu chưa có Git. Không upload riêng `dist/`: cách đó sẽ thiếu API và lưu trữ dùng chung.

| Thiết lập | Giá trị |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | thư mục chứa `package.json`, `api/`, `server/`, `vercel.json` |
| Node.js | 24.x |
| Build Command | `npm run verify` — đã đặt trong `vercel.json` |
| Output Directory | `dist` |
| Install Command | `npm ci` |

Thêm `DATABASE_URL`, `MVP_REVIEW_PASSWORD`, `MVP_SESSION_SECRET`, `GROQ_API_KEY`, `GROQ_MODEL` vào **Project Settings → Environment Variables** cho Production. Nếu cần Preview, cấu hình riêng cho Preview trước khi deploy. Không đặt prefix `VITE_` cho bất kỳ khóa, password, token hoặc database URL nào; build sẽ từ chối.

Các biến phía server trong `.env.local` không tự được đưa lên Vercel. `.vercelignore` đã loại file môi trường, output và thư mục tạm khỏi upload. Sau khi đổi biến môi trường trên Vercel, tạo deployment mới.

CLI (bạn tự đăng nhập/chọn project khi được hỏi):

```powershell
npx vercel
# Sau khi đã cấu hình đủ các biến môi trường trong dashboard:
npx vercel --prod
```

`vercel.json` đã giữ đủ prompt/dataset trong gói function và đặt thời gian function 60 giây. Lệnh gọi Groq có timeout 50 giây. Dataset nguồn được trả qua API yêu cầu đăng nhập, không nằm trong static assets.

## 3. Đăng nhập và chia sẻ URL

Gửi teammate một URL Production ổn định và mật khẩu nghiệm thu qua kênh riêng. Tất cả máy mở đúng URL này. Các username:

| Username | Danh tính nghiệm thu |
| --- | --- |
| `admin` | Quản trị hệ thống |
| `coordinator` | Điều phối viên |
| `staff` | Chuyên viên xử lý |
| `reviewer` | Người duyệt dữ liệu |

Cả bốn dùng `MVP_REVIEW_PASSWORD` bạn đã cấu hình, không phải mật khẩu local `123456`. Bản shared không có nút đăng nhập nhanh hay tự đổi vai; đăng xuất rồi đăng nhập username khác để thử bước xác nhận nhận việc.

Đây là bốn danh tính cố định dùng mật khẩu nghiệm thu chung, không phải hệ thống quản trị người dùng/RBAC đầy đủ cho vận hành thực tế. Người có mật khẩu nghiệm thu được dùng các phân hệ; chỉ tài khoản mang tên người được phân công được xác nhận nhận việc mới. Cookie phiên được ký phía server, HttpOnly, SameSite=Strict, Secure trên Vercel, hết hạn sau 8 giờ. Đổi session secret sẽ vô hiệu hóa các phiên cũ.

## 4. Kiểm tra deployment thật

Sau deploy, giữ cùng mật khẩu nghiệm thu trong `.env.local` và chạy:

```powershell
npm run smoke:deploy -- https://YOUR-PROJECT.vercel.app
# Thêm --ai để gọi một mẫu Groq thật, có dùng hạn mức:
npm run smoke:deploy -- https://YOUR-PROJECT.vercel.app --ai
```

Script kiểm tra chặn truy cập vô danh, đăng nhập, cookie, hai kho dùng chung, dataset được bảo vệ, trạng thái AI và đăng xuất. Không tạo/sửa feedback hoặc nhãn. Nếu dùng Vercel Deployment Protection và CLI bị 403 trước khi đến ứng dụng, hãy kiểm tra thông qua trình duyệt đã có quyền truy cập Vercel; không tắt cơ chế bảo vệ tự động.

Tiếp theo, thực hiện [checklist nghiệm thu hai máy](UAT_CHECKLIST.md). Chưa được đánh dấu nghiệm thu đạt chỉ dựa trên build.

## 5. Hành vi dữ liệu và giới hạn MVP

- Feedback/hồ sơ và dataset/nhãn là hai kho độc lập trong Postgres. Danh sách tự tải lại mỗi 15 giây khi tab đang hiển thị và khi cửa sổ được focus; không tự thay bản đang chỉnh trong form.
- Form giữ phiên bản từ lúc mở. Nếu người khác đã lưu trước, server trả 409 và giữ bản nhập trên màn hình; không tự ghi đè hoặc gộp. Sao chép nội dung cần giữ, trở lại danh sách, đợi tải mới và mở lại hồ sơ. Xung đột hiện áp dụng cho cả kho, kể cả hai người đang chỉnh hai hồ sơ khác nhau.
- Mỗi kho tối đa 3 MB mỗi lần lưu, 5.000 feedback hoặc 5.000 mẫu nhập thêm. CSV shared tối đa 1 MB/lần nhập. Nhãn của bộ nguồn sẵn có không cần nhập lại toàn bộ dataset lên database.
- Dữ liệu từng tạo ở localhost vẫn nằm trong localStorage trình duyệt cũ; không tự đẩy lên cloud hoặc trộn với Neon. Bản cloud mới bắt đầu trống, trừ khi database đã có dữ liệu. Chat AI chỉ giữ trong phiên giao diện, không phải lịch sử chat dùng chung.
- Chưa có reset/xóa dữ liệu qua API, email tự động, CRM/POS, phân ca hay job fine-tune. Các phần này không nằm trong phạm vi nghiệm thu MVP.
- Static frontend có thể được tải công khai, nhưng API dữ liệu, dataset nguồn và AI yêu cầu phiên đăng nhập. Có thể dùng thêm Deployment Protection của Vercel cho nhóm nghiệm thu.

## Khắc phục nhanh

| Hiện tượng | Cần kiểm tra |
| --- | --- |
| Login báo chưa cấu hình / 503 | ba biến DATABASE_URL, MVP_REVIEW_PASSWORD, MVP_SESSION_SECRET; độ dài password/secret; deployment đã redeploy chưa |
| Login báo lưu trữ chưa sẵn sàng | chạy `npm run db:setup` bằng đúng DATABASE_URL; kiểm tra database/branch Neon còn hoạt động |
| AI báo chưa cấu hình | thêm GROQ_API_KEY phía server và redeploy; không thêm VITE_ |
| Hai máy thấy khác dữ liệu | cùng project/URL và cùng Neon database; chờ tối đa 15 giây ở danh sách hoặc tải lại trang |
| 409 khi lưu | người khác đã sửa kho dữ liệu; giữ/copy bản đang nhập rồi mở lại bản mới nhất |
| 413 khi nhập | chia CSV nhỏ hơn 1 MB, kiểm tra tổng kho chưa vượt 3 MB |
| 429 | chờ hết cửa sổ hạn mức; đăng nhập tối đa 10 lần/10 phút/IP, AI 10 lần/phút/tài khoản |
| Dataset tải lỗi sau deploy | function phải có `src/data/onlineReviews.json`; giữ nguyên cấu hình includeFiles |

## Nguồn cấu hình

- [Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Node.js versions của Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Cấu hình functions và includeFiles](https://vercel.com/docs/project-configuration/vercel-json#functions)
- [Neon serverless driver](https://github.com/neondatabase/serverless)
