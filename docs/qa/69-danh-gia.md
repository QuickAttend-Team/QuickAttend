# Đánh giá QuickAttend · #69

**Cả ba người thử đều đánh giá hài lòng ở mức 4 hoặc 5 trên 5.** Dễ dùng và cảm nhận tiết kiệm thời gian cùng đạt 4,67/5. Đề xuất cho phiên bản sau gồm kiểm tra tự động số bản ghi ngoại tuyến và xử lý phần tiêu đề bị che trên Android.

## Phản hồi sau khi dùng thử

[Ba phiếu ẩn danh #68](68-ket-qua.md) có đủ 12 điểm đánh giá. Mỗi câu tính trung bình trên ba câu trả lời. Không có điểm từ 1 đến 3. Tổng 54 điểm trên 12 lượt chấm cho trung bình chung 4,50/5 khi mỗi câu có trọng số bằng nhau. Riêng mức hài lòng đo bằng C5 đạt 4,33/5.

| Tiêu chí | Số lượt chọn 4 | Số lượt chọn 5 | Trung bình /5 | Chọn 4–5 |
| --- | ---: | ---: | ---: | ---: |
| C2 · Dễ dùng | 1 | 2 | 4,67 | 3/3 |
| C3 · Cảm nhận tiết kiệm thời gian | 1 | 2 | 4,67 | 3/3 |
| C4 · Tin cậy kết quả | 2 | 1 | 4,33 | 3/3 |
| C5 · Hài lòng chung | 2 | 1 | 4,33 | 3/3 |

### Đối chiếu với hành vi trên APK

- **Hữu ích.** U1 chấm 4, U2 và U3 chấm 5 cho việc tiết kiệm thời gian. Sentry ghi nhận bốn lần mở phiên và hai lần báo điểm danh thành công. Chưa có phép đo đối chứng với điểm danh thủ công để quy đổi thành số phút tiết kiệm.
- **Dễ dùng.** U1 và U3 chấm 5, U2 chấm 4. Cả ba cho biết không gặp bước khó. Hai sự kiện thất bại trong lượt QA có thể liên quan đến thử tình huống lỗi. Chưa có biên bản T1–T5 để xác nhận tỷ lệ tự hoàn thành.
- **Tin cậy.** U1 và U2 chấm 4, U3 chấm 5. Trong đợt QA, lượt cách tâm khoảng 1 m khớp giờ trên cả hai màn hình, lượt cách khoảng 996 m bị từ chối. Người kiểm thử đã thử gửi lại trên APK cũ. Dữ liệu hiện có chưa cho biết số bản ghi phía máy chủ sau khi kết nối lại.
- **Hài lòng và giao diện.** U3 chấm 5 và muốn giao diện đẹp hơn. U1 không đề xuất thay đổi, U2 bỏ trống câu này. Ảnh QA 17–18 cho thấy thanh trạng thái che tiêu đề. Đây là phát hiện độc lập, U3 không nêu cụ thể màn hình nào.

Cả ba phiếu được tổng hợp chung theo [phạm vi thử nghiệm đã điều chỉnh](68-ket-qua.md). Chênh lệch một nấc điểm của một người làm trung bình thay đổi khoảng 0,33 điểm. Kết quả chỉ mô tả đợt thử này.

## Kết quả kỹ thuật từ các đợt QA

| Bằng chứng | Quan sát | Ý nghĩa |
| --- | --- | --- |
| [Expo Go, 24/12, 17:02–17:04](android-expo-2026-12-24.md) | Demo hoàn tất 3/4 lượt, hủy 1/4. Có 3 sự kiện lỗi JS. | Đếm thao tác. Không gộp với lượt dùng API thật hoặc suy ra số người gặp lỗi. |
| [Expo Go, 25/12, 13:46–13:55](geofence-2026-12-25.md) | 2 lượt bắt đầu, 1 hoàn tất, 1 bị từ chối ngoài vùng theo chủ đích. | Cả hai phản hồi đúng kỳ vọng. Tỷ lệ hoàn tất 50% trong phép thử này chưa phản ánh trải nghiệm người dùng. |
| [Khôi phục phiên](retest-2026-12-25.md) | Đồng hồ chạy đúng sau khóa máy. Buộc dừng Expo Go rồi mở lại vẫn vào đúng phiên. | Hai lỗi #73 và #74 đã qua kiểm tra lại trên Expo Go. [Người thử xác nhận cả hai đạt trên APK cập nhật](android-2026-12-25.md). |

## Kết quả Sentry trên APK ngày 25/12, 21:36:00–21:48:49 (UTC+7)

Đối chiếu [nhật ký hai lượt thử](android-2026-12-25.md) với Sentry Mobile, lọc theo client android. Các số dưới đây đếm sự kiện QA, không đại diện cho ba người điền phiếu.

| Chỉ số | Kết quả | Diễn giải |
| --- | --- | --- |
| Sử dụng | 4 lần mở app, 4 lần mở phiên, 1 lần bàn giao | Có ghi nhận luồng giảng viên. Không suy ra số người dùng riêng biệt. |
| Điểm danh | 3 attempted, 2 completed, 2 dropped (failed), 1 queued | Tỷ số completed/attempted là 2/3 (66,7%). Tổng kết quả vượt số lượt bắt đầu nên chưa thể dùng làm tỷ lệ thành công thực tế. |
| Điểm gián đoạn | 2 failed lúc 21:43:14 và 21:43:20 | Có thao tác thử từ chối chủ đích. Chưa đủ thông tin để gán nguyên nhân hoặc kết luận người dùng bỏ cuộc. |
| GPS | 9/12 lần lấy vị trí thành công (75%), 3/12 bị từ chối quyền (25%) | Đo quyền và khả năng lấy vị trí. Kiểm tra trong vùng riêng bằng danh sách giảng viên. |
| Ngoại tuyến | 1 queued, 1 offline_sync thành công, cách nhau 8 giây | Chưa xác minh tính duy nhất của bản ghi. Khoảng cách hai mốc bao gồm thời gian mất mạng. |
| Ổn định và API | Không thấy js_error, js_crash hay api_request trong khoảng đo | Chưa có mẫu số phiên để tính tỷ lệ crash, chưa đo được độ trễ hoặc tỷ lệ HTTP 4xx/5xx. |

Không dùng thời gian từ mở hộp xác nhận đến bấm gửi để tính độ trễ máy chủ.

## Đề xuất cho [#70](https://github.com/QuickAttend-Team/QuickAttend/issues/70)

| Ưu tiên | Bằng chứng và hành động | Điều kiện kiểm tra lại |
| --- | --- | --- |
| Cao | Ảnh 17–20 hiển thị hai mã phiên khác nhau. Kiểm tra hàng đợi khi đổi phiên và kết nối lại hai lần. | Giảng viên thấy đúng một bản ghi ở phiên gốc, phiên mới không tăng sĩ số. |
| Cao | Kiểm tra hồi quy [#82](https://github.com/QuickAttend-Team/QuickAttend/pull/82) trên máy chủ triển khai khi GPS kém. | Ngoài bán kính vẫn bị từ chối, không tăng lượt hợp lệ và có thể thử lại trong vùng. |
| Trung bình | Đối chiếu sự kiện khi thử lại, mất mạng và đồng bộ. Kiểm tra cấu hình Sentry API. | Từng lần thử có điểm bắt đầu và kết quả rõ ràng. Đo được thời gian xử lý và mã HTTP mà không ghi dữ liệu cá nhân. |
| Trung bình | Chỉnh khoảng cách tiêu đề và nút đăng xuất theo vùng hiển thị an toàn của Android. | Không chồng chữ khi bật hoặc tắt mạng. Hỏi lại người dùng về bố cục sau sửa. |

Hai mục cao là rủi ro cần kiểm chứng. Chưa có bằng chứng về lỗi ghi trùng trong đợt này. Danh sách trên là đề xuất nội bộ, chưa mở issue mới cho từng tồn đọng.
