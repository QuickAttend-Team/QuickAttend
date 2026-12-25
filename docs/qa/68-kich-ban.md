# QuickAttend · Kịch bản thử nghiệm #68

[Xem kết quả ba phiếu ẩn danh](68-ket-qua.md)

**Thời lượng dự kiến 10–15 phút/người.** Dùng chung một phiếu cho cả ba người với mã U1, U2 và U3. Mỗi người trực tiếp cài và dùng APK trên Android. Chỉ gửi [phiếu phản hồi](68-phan-hoi.md) sau khi người đó đã thao tác.

## Thu phản hồi bằng Google Forms và ghi quan sát riêng

1. Người điều phối gửi riêng liên kết trả lời Google Forms và cấp mỗi người một mã khác nhau. Người quan sát mở [phiếu HTML](68-form.html) bằng trình duyệt trên máy tính. Nếu nhận qua GitHub, tải tệp về trước khi mở. Mỗi người dùng một mã xuyên suốt. Người quan sát giữ máy giảng viên thứ hai.
2. Xin đồng ý trước khi ghi chép. Nếu người thử từ chối, dừng thu thập. Chọn mục **Quan sát viên**, ghi mã build, giờ bắt đầu và kết thúc, kết quả T1–T5 và thời gian từng bước. Nếu chưa thử, chọn đúng trạng thái và bỏ trống thời gian.
3. Lưu CSV quan sát rồi xóa phiếu trên màn hình. Mời người thử tự điền Google Forms một lần. Nếu không dùng được Google Forms, dùng tab **Phản hồi** của phiếu HTML và lưu CSV thay thế. Không đếm hai lần cùng một người. Lưu riêng ngoài Git, chỉ đưa kết quả đã ẩn danh vào [bảng tổng hợp](69-danh-gia.md).
4. Giữ ảnh cũ trong [báo cáo QA](android-2026-12-25.md) đúng đợt chụp. Với bản có Sentry, ghi lại giờ và thao tác rồi đối chiếu sự kiện trên dashboard. Chỉ bổ sung ảnh cho lỗi mới hoặc nội dung thay đổi. Không dùng ảnh QA cũ làm bằng chứng người ngoài nhóm đã thử bản mới.

## Chuẩn bị

Chuẩn bị APK, tài khoản thử giảng viên, sinh viên và một giảng viên nhận bàn giao trên máy thứ hai do người điều phối giữ. Dùng tài khoản sinh viên riêng cho từng máy. Chuẩn bị mẫu lớp gần vị trí thử và mẫu lớp ở xa. Mỗi lần chỉ mở một phiên thử, đóng phiên trước khi đổi mẫu.

**Lời mở đầu**
“Bạn hãy thử dùng QuickAttend như trong một buổi học. Chúng mình muốn biết ứng dụng có dễ dùng không. Bạn cứ nói ra điều khiến bạn bối rối và có thể dừng bất cứ lúc nào. Bạn có đồng ý để mình ghi chú ẩn danh không?”

Xin phép riêng trước khi chụp ảnh hoặc quay màn hình. Che tên, email, mã phiên, mã thiết bị và tọa độ trước khi chia sẻ.

## Nhiệm vụ

Đọc cho người tham gia cột giữa. Bấm giờ từng nhiệm vụ. Để họ tự tìm cách làm trước, ghi lại nếu phải gợi ý.

| Mã | Đọc cho người tham gia | Điều cần quan sát |
| --- | --- | --- |
| T1 | Hãy đăng nhập bằng tài khoản giảng viên được cấp và mở một phiên điểm danh cho lớp gần đây. | Vào đúng vai trò, mở đúng một phiên, thấy đồng hồ. |
| T2 | Bạn sắp nghỉ dạy. Hãy bàn giao lớp cho giảng viên có email thử được cung cấp. | Kết thúc phiên cũ nếu cần. Kiểm tra trên máy thứ hai xem người nhận có thấy lớp được giao không. |
| T3 | Bây giờ hãy đăng nhập bằng tài khoản sinh viên và điểm danh cho lớp đang mở. | Người điều phối mở phiên gần. Ghi kết quả GPS và kiểm tra danh sách giảng viên chỉ có một lượt hợp lệ. |
| T4 | Hãy thử điểm danh cho lớp tiếp theo và giải thích thông báo bạn nhận được. | Mở phiên ở xa. Ứng dụng từ chối ngoài vùng, người dùng hiểu lý do và biết cách xử lý. |
| T5 | Mở màn hình điểm danh của phiên mới. Tắt Wi-Fi và dữ liệu di động, xác nhận điểm danh rồi bật mạng lại. | Dùng phiên gần mới. Kiểm tra thông báo lưu tạm và số bản ghi sau khi kết nối lại. Nếu chưa xác minh được, ghi rõ. |

## Biên bản · Sao chép một bản cho mỗi người

Mã U1 / U2 / U3 · Ngày giờ ___ · Phiên bản APK ___ · Android ___ · Đồng ý ghi chú ___ · Đồng ý chụp/quay ___

| Mã | Thời gian (giây) | Tự làm được / Cần giúp / Không xong / Chưa thử | Lỗi, điểm khó hiểu hoặc lời người thử |
| --- | --- | --- | --- |
| T1 | | | |
| T2 | | | |
| T3 | | | |
| T4 | | | |
| T5 | | | |

Kết thúc bằng phiếu phản hồi cùng mã người thử. Lưu minh chứng đã ẩn danh kèm biên bản.
