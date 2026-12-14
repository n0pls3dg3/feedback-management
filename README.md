# Feedback & Improvement

Mỗi website phục vụ một cửa hàng duy nhất: ghi nhận và phân loại feedback khách hàng, điều phối xử lý, xem báo cáo và kiểm chứng cải tiến. Không chọn loại hình kinh doanh, doanh nghiệp hoặc chi nhánh trong quá trình sử dụng.

Bản deploy Vercel dùng **Neon Postgres chung giữa các máy** và đăng nhập phía server. Xem [hướng dẫn deploy Vercel](DEPLOY_VERCEL.md) và [checklist nghiệm thu hai máy](UAT_CHECKLIST.md). Thư mục hiện tại: `feedback-system`.

## Chạy ứng dụng

Yêu cầu Node.js 24.x và npm. Xem [hướng dẫn chỉnh sửa và bàn giao](CONTRIBUTING.md) để tìm đúng phần code.

```powershell
npm ci
npm run dev
```

Mở http://localhost:5173/. Đăng nhập demo: `admin / 123456`. Các tài khoản `coordinator`, `staff`, `reviewer` dùng cùng mật khẩu demo; có thể đổi vai trong sidebar desktop. Đây là chế độ phát triển local. Bản build production luôn yêu cầu đăng nhập server bằng mật khẩu nghiệm thu và dùng database chung.

## Các phân hệ

- **Feedback khách hàng:** nhập nội dung feedback cùng kênh tiếp nhận và điểm khách hàng chấm (nếu có). Dữ liệu vận hành ban đầu trống; không tạo khiếu nại giả từ tập huấn luyện.
- **Cải tiến & playbook:** kế hoạch liên kết với hồ sơ feedback, có người phụ trách, hạn, tiêu chí, bằng chứng và cập nhật hướng dẫn.
- **Quy trình vận hành:** tám bước từ tiếp nhận đến cá nhân hóa / đo quay lại.
- **AI phân tích feedback:** gọi Groq theo một prompt dành cho cửa hàng; tách từng góp ý, kiểm tra câu trích và giữ riêng điểm dự đoán.
- **Dữ liệu huấn luyện AI:** kho review nguồn, gán nhãn, duyệt và xuất tập dữ liệu. CSV ngành cà phê là tập dữ liệu khởi đầu cho AI.

Xem [mô hình dữ liệu, workflow và giới hạn](FEEDBACK_SYSTEM.md).

Màn thêm feedback hỗ trợ **Lưu và thêm tiếp** khi nhập nhiều phản hồi cùng nguồn. Hồ sơ mở ở tab **Tổng quan** để đọc báo cáo, với các nhóm **Xử lý**, **Cải tiến**, **Lịch sử** và thao tác xuất CSV riêng cho từng hồ sơ.

Màn hình AI mở đầu với câu hỏi “Bạn muốn phân tích phản hồi nào?” và ô nhập ở giữa. Sau khi gửi, giao diện chuyển sang khung chat toàn chiều rộng và ô nhập nằm dưới. Thanh điều hướng dọc bên trái luôn hiển thị trên desktop; trên mobile dùng Menu. Không hiển thị gợi ý mẫu; nút **Chat mới** quay lại intro. Ô nhập gọn và tự giãn tối đa 96px. Mỗi feedback vẫn được phân tích độc lập.

## Kiểm tra

```powershell
npm run verify
```

## Kết nối Groq

Khóa chỉ được đọc ở server; `.env.local` bị loại khỏi source control và không đóng gói vào frontend. Dùng khóa mới nếu khóa cũ đã được chia sẻ trong chat.

```powershell
npm run configure:groq
npm run dev
```

Lệnh cấu hình ẩn ký tự khi nhập. Không thêm `VITE_` vào tên biến khóa. Model mặc định: `openai/gpt-oss-20b`, có thể đổi `GROQ_MODEL` phía server. Mở **AI phân tích feedback** để thử, hoặc phân tích trực tiếp trong hồ sơ / màn hình gán nhãn. Chỉ nội dung được chọn được gửi tới Groq khi bấm phân tích, không gửi cả CSV.

```powershell
npm run test:groq
```

Kiểm tra này gọi API thật bằng câu mẫu trong script, có thể tiêu tốn hạn mức Groq. `npm test` dùng mock, không gọi API thật. Xem [chi tiết tích hợp AI](AI_INTEGRATION.md).

## Tài liệu bàn giao

- [Hướng dẫn chỉnh sửa code](CONTRIBUTING.md): cấu trúc thư mục, local/shared và quy trình kiểm tra.
- [Deploy Vercel](DEPLOY_VERCEL.md) và [checklist nghiệm thu](UAT_CHECKLIST.md).
- [Trạng thái sẵn sàng MVP](MVP_READINESS.md): kết quả kiểm tra và phần cloud cần cấu hình.
- [Gallery 26 ảnh chức năng](function-capture/index.html): mở file sau khi clone để xem offline; dữ liệu trong ảnh là minh họa.
- [Slide trình bày](docs/presentations/README.md).

File `.env.local`, dependencies, build, file tạm và bản ZIP chia sẻ không nằm trong Git. Bộ ảnh gốc được giữ trong repo; gallery và slide được loại khỏi upload Vercel.
