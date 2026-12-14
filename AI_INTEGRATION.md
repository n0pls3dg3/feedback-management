# Tích hợp Groq — phân tích feedback

## Nguồn và phạm vi

Người dùng cung cấp repo `https://github.com/n0pls3dg3/cafe-review-mvp-public`, sau đó dán trực tiếp system prompt, README và script PowerShell vào chat khi môi trường chưa đọc được GitHub. Tích hợp dựa trên nội dung đã được dán, không tuyên bố đã clone hoặc kiểm tra toàn bộ repo.

- `config/ai/system-prompt-store.txt`: prompt duy nhất đang dùng, dành cho một cửa hàng. Không có lựa chọn doanh nghiệp / cà phê trong UI hoặc API phân tích.
- Backend đọc lại prompt cố định khi phân tích; metadata có SHA-256 của prompt, model và thời điểm để truy vết.
- Model mặc định `openai/gpt-oss-20b`; sử dụng Groq Chat Completions và strict JSON Schema theo [tài liệu Groq](https://console.groq.com/docs/structured-outputs).

Đây là suy luận bằng model có sẵn theo system prompt, chưa phải huấn luyện hoặc fine-tuning trên CSV.

## Luồng sử dụng

1. **AI phân tích feedback:** phân tích một đoạn phản hồi trong ngữ cảnh cửa hàng. Kết quả thử không tạo feedback và không tạo nhãn training.
2. **Hồ sơ vận hành:** AI tách các góp ý. Người dùng có thể chọn nhóm của từng góp ý cho hồ sơ nháp; không tự điền vào trường hành động đã thực hiện, không tự nhận việc hoặc khép lại hồ sơ. Áp dụng nhóm gợi ý yêu cầu nhân viên kiểm tra lại phân loại.
3. **Gán nhãn dataset:** có thể phân tích văn bản đã rà soát, chọn nhóm gợi ý; người duyệt vẫn phải xác nhận sắc thái, ưu tiên và rà soát thông tin cá nhân. Gợi ý AI không tự trở thành nhãn chuẩn.

Frontend chỉ gửi `text` qua API ứng dụng. Backend tự chọn prompt duy nhất; trường `profile` từ client cũ không thay đổi prompt hoặc schema. Backend gửi lời bình trong user message, prompt trong system message. Không gửi số sao nguồn, không gửi toàn bộ CSV và không đưa khóa vào request từ browser.

## Kết quả

```json
{
  "predicted_stars": 3,
  "needs_review": false,
  "issues": [
    { "quote": "chờ 30 phút", "department": "Vận hành", "action": "Kiểm tra thời gian ra món." },
    { "quote": "toilet bẩn", "department": "Cơ sở vật chất", "action": "Kiểm tra vệ sinh toilet." }
  ]
}
```

`predicted_stars` là ước lượng từ lời bình, không thay điểm khách chấm hoặc điểm đánh giá sau xử lý. Feedback trống trả `null`, `needs_review=true`, `issues=[]` mà không gọi nhà cung cấp.

Backend chỉ chấp nhận số nguyên 1–5, cờ boolean và danh sách issue hợp lệ. Quote phải có trong văn bản gốc; nếu chỉ khác hoa/thường hoặc khoảng trắng thì lấy lại chính đoạn gốc. Góp ý không khớp, bộ phận sai hoặc action trống bị loại và bật `needs_review`. `needs_review=false` không thay thế bước duyệt bởi nhân viên. Không tự suy ra nguyên nhân gốc hay xác nhận hiệu quả cải tiến từ output.

## Cấu hình và chạy

`npm run configure:groq` nhận khóa qua terminal ẩn ký tự và lưu vào `.env.local`. File này bị ignore, chỉ server đọc. Không dùng biến `VITE_GROQ_API_KEY`; biến `VITE_` có thể xuất hiện trong bundle browser. Khóa từng được đăng trong chat cần được thay và thu hồi khóa cũ ở Groq Console. Không đưa file môi trường vào báo cáo / bản chia sẻ.

`npm run dev` chạy cả giao diện và API. `npm run preview` chạy API shared giống production và cần cấu hình Neon/session. Deploy Vercel dùng các entry point trong `api/`; đưa riêng `dist/` lên static hosting sẽ thiếu API.

- `GET /api/ai/status`: thông báo có cấu hình khóa hay chưa, model; không trả khóa.
- `POST /api/ai/analyze`: JSON `{ "text": "..." }`, tối đa 8.000 ký tự. Không chọn profile hoặc đường dẫn prompt từ browser.
- Riêng API chế độ local chỉ nhận loopback (`localhost` / `127.0.0.1` / IPv6 loopback), cùng nguồn. Truy cập qua LAN bị từ chối, tránh mở khóa dùng chung cho mạng nội bộ trong khi chưa có xác thực server.
- Giới hạn 10 request / phút và một request đồng thời, timeout nhà cung cấp 50 giây. Không tự retry để tránh gọi lặp.
- Lỗi 401 / 402 / 413 / 429 được chuyển thành thông báo có kiểm soát; không chuyển nguyên văn body lỗi nhà cung cấp hoặc credential về browser.

Giới hạn cục bộ không thay xác thực, giới hạn chi phí, phân quyền tenant hoặc rate limit phân tán khi triển khai production.

Bản Vercel yêu cầu phiên đăng nhập cho AI, dùng rate limit trong Postgres để các function instance chia sẻ hạn mức. API local vẫn dùng giới hạn trong bộ nhớ; xem [hướng dẫn deploy](DEPLOY_VERCEL.md).

## Kiểm chứng

- `npm test`: 34 kiểm thử cho hệ thống, gồm contract API, prompt cố định cho cửa hàng, schema, quote chính xác, nội dung trống, quote không khớp, lỗi nhà cung cấp, JSON chưa đầy đủ, bảo vệ khóa, UTF-8 phân mảnh và tách dataset / vận hành.
- `npm run build`: build production thành công. Đã kiểm tra bundle không chứa chuỗi khóa Groq.
- `npm run test:groq`: kiểm tra API thật bằng câu mẫu, đã nhận hai góp ý Vận hành và Cơ sở vật chất, mỗi quote khớp bản gốc.
- Kiểm tra trình duyệt: các câu phản hồi mẫu đều trả hai góp ý riêng; điểm dự đoán hiển thị riêng. Không sửa dữ liệu vận hành hoặc nhãn đã duyệt khi chạy thử.

Các kiểm tra ví dụ xác nhận kết nối và hợp đồng dữ liệu, không phải phép đo độ chính xác của model trên dataset.
