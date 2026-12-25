# Đánh giá QuickAttend · #69

Đợt thử dự kiến gồm 3 người ngoài nhóm. Chưa thu phản hồi. [#68](https://github.com/QuickAttend-Team/QuickAttend/issues/68) và [#69](https://github.com/QuickAttend-Team/QuickAttend/issues/69) đang yêu cầu ít nhất 5 người, nên kết quả từ 3 người chỉ đáp ứng phạm vi đợt thử này.

## Kết quả kỹ thuật trước khi mời người thử

| Bằng chứng | Quan sát | Ý nghĩa |
| --- | --- | --- |
| [Expo Go, 24/12, 17:02–17:04](android-expo-2026-12-24.md) | Demo hoàn tất 3/4 lượt, hủy 1/4. Có 3 sự kiện lỗi JS. | Đếm thao tác. Không gộp với lượt dùng API thật hoặc suy ra số người gặp lỗi. |
| [Expo Go, 25/12, 13:46–13:55](geofence-2026-12-25.md) | 2 lượt bắt đầu, 1 hoàn tất, 1 bị từ chối ngoài vùng theo chủ đích. | Cả hai phản hồi đúng kỳ vọng. Tỷ lệ hoàn tất 50% trong phép thử này chưa phản ánh trải nghiệm người dùng. |
| [Khôi phục phiên](retest-2026-12-25.md) | Đồng hồ chạy đúng sau khóa máy. Buộc dừng Expo Go rồi mở lại vẫn vào đúng phiên. | Hai lỗi #73 và #74 đã qua kiểm tra lại trên Expo Go. Cần kiểm tra bản cài. |

Chưa có độ trễ API điểm danh tương ứng hoặc tỷ lệ crash trên APK. Không dùng thời gian từ mở hộp xác nhận đến bấm gửi để tính độ trễ máy chủ.

## Ghi kết quả sau khi thử APK

Dùng [kịch bản](68-kich-ban.md) và [phiếu phản hồi](68-phan-hoi.md). Ghi phiên bản APK, thời gian bắt đầu và kết thúc theo UTC+7. Mỗi ô T ghi kết quả và số giây. Ghi riêng việc cần trợ giúp. T4 đạt khi người thử nhận biết đúng lý do bị từ chối.

| Mã | T1 | T2 | T3 | T4 | T5 | C2 dễ dùng | C3 hữu ích | C4 tin cậy | C5 hài lòng | C6 khó khăn và C7 đề xuất |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| U1 | | | | | | | | | | |
| U2 | | | | | | | | | | |
| U3 | | | | | | | | | | |

- **Hữu ích.** Đối chiếu C3 với thời gian hoàn thành T3 và lời nhận xét. Chỉ kết luận tiết kiệm thời gian thực tế nếu có phép đo đối chứng.
- **Dễ dùng.** Ghi số người tự hoàn thành từng nhiệm vụ trên số người đã thử, kèm C2 và bước phải hướng dẫn.
- **Tin cậy.** So sánh C4 với kết quả T3–T5, danh sách giảng viên và [số liệu Sentry](monitoring.md) cùng khung giờ. Tách lượt ngoài vùng có chủ đích. Chỉ dùng dữ liệu tổng hợp, không gán sự kiện cho từng người.
- Báo cáo C5 và các đề xuất lặp lại. Loại câu chưa đủ trải nghiệm khỏi mẫu số, ghi rõ số phản hồi hợp lệ. Không công bố dữ liệu cá nhân.

## Ưu tiên kiểm tra trước phát hành

1. **Cao** · Kiểm tra máy chủ đã nhận [#82](https://github.com/QuickAttend-Team/QuickAttend/pull/82). Ngoài vùng phải bị từ chối kể cả khi GPS kém, số lượt hợp lệ không tăng và có thể thử lại.
2. **Cao** · Xác nhận T5 chỉ tạo một lượt hợp lệ sau hai lần kết nối lại. Đối chiếu cả điện thoại và danh sách giảng viên.
3. **Trung bình** · Kiểm tra nhãn lỗi JS khi khởi động lại và số đo thời gian phản hồi điểm danh trên bản cài.

Sau khi thu dữ liệu, chọn cải tiến cho #70 theo mức ảnh hưởng và số người gặp, dẫn chứng bằng kết quả nhiệm vụ, phản hồi ẩn danh và sự kiện kỹ thuật. Chưa có kết luận từ người dùng.
