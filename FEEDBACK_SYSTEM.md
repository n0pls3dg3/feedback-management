# Hệ thống feedback và cải tiến cửa hàng

## Mục tiêu

Mỗi website dành riêng cho một cửa hàng. Cửa hàng ghi nhận feedback khách hàng, tạo hồ sơ phân loại, kiểm tra bởi nhân viên, phân công, giải quyết, đánh giá và chuyển thành cải tiến được kiểm chứng. Không có luồng chọn ngành, chọn doanh nghiệp hoặc chọn chi nhánh.

Danh mục hiện tại là danh mục chung cho sản phẩm, dịch vụ, thời gian xử lý, thanh toán, giao nhận, ứng dụng, cơ sở vật chất và an toàn / bảo mật. Danh mục phản ánh nội dung feedback và bộ phận xử lý, không phân loại loại hình kinh doanh.

## Triển khai shared MVP

Production build dùng 8 Vercel Functions và Neon Postgres; API dữ liệu/AI/dataset yêu cầu cookie phiên được ký phía server. Hai kho `operations` và `training` dùng phiên bản để từ chối cập nhật cũ (409); lưu lịch sử, danh tính và kiểm tra nghiệp vụ ở server. UI tải lại danh sách mỗi 15 giây khi đang hiển thị, dừng refresh trong lúc chỉnh form. Hướng dẫn: [DEPLOY_VERCEL.md](DEPLOY_VERCEL.md).

Các mô tả localStorage dưới đây chỉ áp dụng cho `npm run dev` ở chế độ local. Không tự chuyển dữ liệu localStorage lên cloud. Dataset nguồn được API phục vụ sau đăng nhập, không đưa vào bundle tĩnh.

## Hai luồng dữ liệu độc lập

### Vận hành cửa hàng

Khóa localStorage: `business_feedback_operations_v1`, gồm `feedbacks` và `cases`.

- Feedback ghi nhận mới: ID riêng, kênh, nội dung, điểm tùy chọn và thời điểm tiếp nhận. Không yêu cầu nhập tên cửa hàng hay cơ sở cho từng feedback.
- Giữ khóa lưu trữ cũ để tương thích: không xóa feedback, hồ sơ hoặc lịch sử có sẵn. Metadata doanh nghiệp / đơn vị trong bản ghi cũ được bảo toàn nhưng không dùng để chia dữ liệu, lọc hoặc xuất báo cáo mới.
- Không tự lấy review từ CSV huấn luyện hoặc dữ liệu demo cũ để tạo feedback vận hành.
- Các chỉ số dashboard, hồ sơ và kế hoạch cải tiến chỉ dựa trên dữ liệu vận hành.
- Xuất CSV báo cáo không gồm sở thích cá nhân và mã giao dịch của khách.

### Chuẩn bị huấn luyện AI

Khóa localStorage: `business_feedback_training_v1`, gồm review nguồn nhập thêm và `annotations`. Tập nguồn sẵn có nằm tại `src/data/onlineReviews.json`, chỉ được tải khi mở phân hệ dữ liệu AI.

Nguồn ban đầu: `Highlands_TrungNguyen_reviews_chia_se.csv`, do người dùng cung cấp. Tổng cộng 5.843 review; 1.518 không có nội dung văn bản. Bản dữ liệu ứng dụng không lấy các cột `user_name`, `user_meta`; nội dung review vẫn cần rà soát thông tin cá nhân trước khi duyệt.

Bộ dữ liệu thuộc miền cà phê (Highlands / Trung Nguyên). Đây là dữ liệu khởi đầu phục vụ huấn luyện, chưa phải bằng chứng model có thể tổng quát sang các ngành khác. Ngày trong nguồn có độ chính xác day / week / month / year / exact; không giả định mọi ngày là ngày chính xác.

Quy trình chuẩn bị dữ liệu:

1. Đọc / nhập CSV nguồn theo cùng schema. Hỗ trợ BOM, tiếng Việt, dấu phẩy, ngoặc kép và xuống dòng trong nội dung. Từ chối toàn bộ lần nhập lỗi trước khi ghi. Bỏ qua trùng theo khóa nguồn + thương hiệu + chi nhánh + ID review; không ghi đè nhãn cũ.
2. Loại review chỉ có điểm khỏi mẫu huấn luyện phân loại văn bản.
3. Người duyệt rà soát văn bản dùng huấn luyện, loại thông tin cá nhân, gán ba nhãn: chủ đề, sắc thái và mức ưu tiên. Điểm sao là metadata, không tự trở thành nhãn chuẩn.
4. Lưu nháp hoặc duyệt mẫu. Mẫu nháp, thiếu nhãn, chưa rà soát thông tin cá nhân không được xuất.
5. Gom nhóm văn bản chuẩn hóa Unicode, chữ thường, dấu câu và khoảng trắng. Mỗi nhóm nội dung chỉ xuất một mẫu; nhóm có nhãn mâu thuẫn bị loại để rà soát.
6. Gán tập train / validation / test theo hash của nhóm nội dung, mục tiêu khoảng 80 / 10 / 10. Tỷ lệ thực tế phụ thuộc mẫu được duyệt, không bảo đảm từng tập có mẫu khi dữ liệu ít. Nội dung trùng chuẩn hóa không bị chia giữa các tập; nội dung gần giống vẫn cần kiểm tra thủ công.
7. Xuất JSONL cho từng tập, gồm văn bản, nhãn và provenance. Đây là schema trung gian, chưa phải định dạng riêng của một nhà cung cấp AI. Không xuất tên tài khoản reviewer gốc hoặc metadata người viết; người duyệt nhãn trong hệ thống được lưu trong provenance.

Chưa chạy job huấn luyện riêng, chưa có model registry hoặc kết quả đánh giá trên toàn bộ tập test. Đã tích hợp model có sẵn của Groq để suy luận theo system prompt. Chỉ gửi văn bản đang chọn khi người dùng bấm phân tích, không tải toàn bộ dataset lên. Muốn triển khai model cần chọn kiến trúc, chuẩn bị dữ liệu gán nhãn có kiểm soát, cấu hình môi trường huấn luyện và đánh giá trên tập test được giữ riêng. Cần đóng băng phiên bản dataset và manifest chia tập trước mỗi thí nghiệm để so sánh kết quả ổn định.

## Workflow vận hành

1. **Tiếp nhận:** ghi phản hồi khách hàng, giữ nội dung gốc.
2. **Phân tích và hồ sơ nháp:** gợi ý ban đầu bằng quy tắc; Groq hỗ trợ tách góp ý và đề xuất bộ phận khi được yêu cầu. Điểm AI dự đoán giữ riêng với điểm nguồn; không tuyên bố model đã train từ CSV.
3. **Nhân viên kiểm tra:** xác nhận bản gốc và chỉnh phân loại trước khi chuyển bước.
4. **Phân công:** ghi người có thẩm quyền, hạn xử lý và xác nhận nhận case. Chỉ tài khoản demo tương ứng tên người được giao có thể xác nhận nhận việc mới. Ca làm, tải việc và sẵn sàng hiện kiểm tra thủ công.
5. **Phản hồi và giải quyết:** ghi hành động thực hiện và kết quả; không tự gửi email hoặc đăng lên nền tảng.
6. **Đánh giá:** giữ riêng điểm trải nghiệm ban đầu, đánh giá nội bộ và khách đánh giá sau xử lý. Điểm sau xử lý cần bằng chứng khách đánh giá; chưa có LLM quy đổi lời nhận xét sang benchmark.
7. **Cải tiến:** coaching / corrective action, owner, deadline, tiêu chí, bằng chứng hiệu quả, playbook. Hồ sơ cần cải tiến chỉ khép lại sau khi đủ kiểm chứng.
8. **Cá nhân hóa / đo quay lại:** lưu sở thích khách đồng ý chia sẻ; bỏ đồng ý xóa trường này trong bản đang chỉnh. Chỉ ghi giao dịch quay lại khi có mã case / QR tự nguyện; chưa xác minh qua CRM / POS, chưa tính tỷ lệ quay lại hoặc A/B.

## Phạm vi bản mẫu

Toàn bộ luồng vận hành phục vụ một cửa hàng trên mỗi website. Form tiếp nhận, danh sách, báo cáo và AI dùng chung ngữ cảnh cửa hàng; không có filter doanh nghiệp / ngành / thương hiệu. AI chỉ gửi văn bản tới một prompt cố định phía server. Metadata nguồn của dataset huấn luyện vẫn được giữ đúng nguồn, không chuyển thành feedback của cửa hàng.

Các khóa localStorage riêng giúp phân tách luồng dữ liệu trong bản mẫu, không thay thế phân quyền bảo mật. Chế độ local dùng backend Vite và dữ liệu trên trình duyệt. Bản shared dùng API server và Neon; chưa có quản trị người dùng/RBAC đầy đủ, cách ly tenant dùng chung database, lịch ca, thông báo nền, kết nối CRM, tiếp nhận tự động hoặc bộ máy điều phối AI. Mỗi website/cửa hàng cần database hoặc Neon branch riêng.

Bộ ảnh giao diện hiện tại nằm trong `function-capture/`; tài liệu trình bày cuối nằm trong `docs/presentations/`. Các tài liệu này không được ứng dụng nạp và không được upload khi deploy Vercel.

## Kiểm chứng

`npm test` kiểm tra nhập CSV, đối soát tập nguồn, tạo feedback cho một cửa hàng, ràng buộc workflow, consent, dữ liệu vận hành tách khỏi training, điều kiện duyệt nhãn, mẫu trống, loại trùng, nhãn mâu thuẫn và xuất JSONL theo tập. `npm run build` kiểm tra và đóng gói ứng dụng production.
