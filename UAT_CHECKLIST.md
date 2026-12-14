# Checklist nghiệm thu MVP — hai máy

Deployment URL: ____________________  Ngày: ____________________

Người thử A: ____________________  Người thử B: ____________________

Dùng dữ liệu kiểm tra và cùng một URL của deployment. Không dùng mật khẩu local 123456 cho bản shared. Các ô dưới cần được teammate kiểm tra trên deployment thật, chưa được đánh dấu trước.

## Cổng kỹ thuật

- [ ] `npm run verify` đạt trên source đang deploy.
- [ ] `npm run db:setup` thành công với Neon của deployment.
- [ ] Smoke API không có AI đạt; smoke `--ai` đạt nếu có khóa Groq.
- [ ] Không đăng nhập thì `/api/store/operations` và `/api/training/source` trả 401.
- [ ] Không có khóa, database URL, password nghiệm thu hoặc dataset JSON trong static assets.

## Đăng nhập

- [ ] Máy A đăng nhập `admin`; máy B đăng nhập `coordinator` bằng mật khẩu nghiệm thu.
- [ ] Mật khẩu sai bị từ chối; không có đăng nhập nhanh/bỏ qua phía client.
- [ ] Tải lại trang vẫn giữ phiên; đăng xuất rồi tải lại trang yêu cầu đăng nhập.
- [ ] Thanh điều hướng trái dùng được trên desktop; Menu trên mobile mở/đóng và chuyển đúng phân hệ.

## Feedback và báo cáo dùng chung

- [ ] A thêm feedback chỉ bằng nội dung và kênh, không nhập doanh nghiệp/chi nhánh. B thấy feedback ở danh sách sau tối đa 15 giây hoặc tải lại.
- [ ] Lưu và thêm tiếp giữ kênh, xóa nội dung/điểm, đưa focus về ô nhập; chỉ lưu đúng một bản ghi mỗi lần bấm.
- [ ] Để trống nội dung bị chặn; điểm khách chưa chấm được giữ là trống, không tự điền số sao.
- [ ] Tìm kiếm và lọc trạng thái trả đúng kết quả; không còn filter doanh nghiệp/cà phê.
- [ ] Tổng quan hiển thị đúng phản hồi gốc, trạng thái, phụ trách, hạn, đánh giá và cải tiến.
- [ ] Nhập dữ liệu ở Xử lý, chuyển Cải tiến rồi quay lại: bản nháp vẫn còn.
- [ ] Lưu thất bại/đang lưu không báo thành công và không làm mất bản nhập; form khóa thao tác trong lúc lưu.
- [ ] CSV tổng và CSV từng hồ sơ tải được, mở được tiếng Việt, không chứa sở thích hoặc mã giao dịch khách.

## Workflow và người phụ trách

- [ ] Không thể chuyển khỏi Chờ kiểm tra khi chưa kiểm tra/tóm tắt.
- [ ] Chờ nhận việc cần người phụ trách và hạn; Đang xử lý cần người được giao tự xác nhận.
- [ ] Thử giao cho `staff`: `admin` không tự xác nhận thay. Đăng nhập `staff` để nhận việc và lưu.
- [ ] Chờ đánh giá cần hành động/kết quả; đánh giá khách hàng cần bằng chứng riêng.
- [ ] Khép hồ sơ có cải tiến cần kế hoạch, tiêu chí, bằng chứng, playbook và xác nhận kiểm chứng.
- [ ] B mở lại sau khi A lưu: thấy đúng dữ liệu mới và lịch sử ghi danh tính người lưu phía server.

## Chống ghi đè

- [ ] A và B cùng mở hồ sơ từ một phiên bản.
- [ ] A lưu thay đổi thành công.
- [ ] B lưu bản đang mở: nhận thông báo xung đột 409, bản A không bị thay thế; nội dung B vẫn còn để sao chép.
- [ ] B trở lại danh sách, tải mới/mở lại và lưu từ phiên bản mới thành công.

## AI và dữ liệu huấn luyện

- [ ] Intro AI có câu hỏi/ô nhập ở giữa; không có chọn loại hình hoặc gợi ý mẫu.
- [ ] Mẫu “Chờ hỗ trợ 30 phút, nhà vệ sinh bẩn.” trả câu trích thật và đề xuất cho từng góp ý; không tự tạo hồ sơ xử lý.
- [ ] Dừng/thử lại/sao chép kết quả dùng được; không gửi được nội dung quá 8.000 ký tự.
- [ ] Dataset chỉ tải sau đăng nhập; review nguồn không tự thành feedback vận hành.
- [ ] A lưu nhãn nháp; B mở lại thấy nhãn. Duyệt thiếu nhãn hoặc chưa rà soát thông tin cá nhân bị chặn.
- [ ] Nhập CSV shared dưới 1 MB thành công; quá giới hạn báo rõ, không lưu nửa chừng.
- [ ] Xuất JSONL chỉ gồm mẫu đã duyệt hợp lệ của tập được chọn.

## Giao diện và dữ liệu sau deploy

- [ ] Desktop 1366px và mobile 390px: không tràn ngang ngoài vùng bảng có cuộn; nút lưu/gửi dùng được.
- [ ] Tắt/mở lại trình duyệt rồi đăng nhập: vẫn đọc dữ liệu Neon.
- [ ] Redeploy cùng DATABASE_URL: feedback, hồ sơ và nhãn vẫn còn.

Kết quả: [ ] Đạt  [ ] Cần sửa

Lỗi cần sửa (màn hình, bước tái hiện, kết quả mong đợi/thực tế):

________________________________________________________________________
