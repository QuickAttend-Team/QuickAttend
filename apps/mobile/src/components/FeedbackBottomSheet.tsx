import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { FONTS, COLORS, RADIUS } from "../theme/typography";

export type FeedbackSheetStatus =
  | "SUCCESS"
  | "OUT_OF_BOUNDS"
  | "DEVICE_MISMATCH"
  | "OFFLINE_QUEUED";

export interface FeedbackBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  status: FeedbackSheetStatus;
  title?: string;
  roomName?: string;
  distanceMeters?: number;
  radiusMeters?: number;
  timestamp?: string;
  deviceUuid?: string;
  pendingCount?: number;
  isFlagged?: boolean;
  message?: string;
  onRetry?: () => void;
}

function maskDeviceUuid(uuid?: string): string {
  if (!uuid) return "Chưa xác định";
  if (uuid.length <= 12) return uuid;
  return `${uuid.slice(0, 8)}•••${uuid.slice(-4)}`;
}

export function FeedbackBottomSheet({
  visible,
  onClose,
  status,
  title = "Môn học",
  roomName = "Phòng học",
  distanceMeters = 0,
  radiusMeters,
  timestamp,
  deviceUuid,
  pendingCount = 1,
  isFlagged = false,
  message,
  onRetry,
}: FeedbackBottomSheetProps) {
  const displayTime =
    timestamp ||
    new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  const roundedDistance = Math.max(0, Math.round(distanceMeters));
  const overflowMeters =
    typeof radiusMeters === "number" && roundedDistance > radiusMeters
      ? roundedDistance - radiusMeters
      : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.notch} />

          <ScrollView
            style={styles.scrollWrap}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. SUCCESS STATE */}
            {status === "SUCCESS" ? (
              <>
                <View style={[styles.iconCircle, styles.successCircle]}>
                  <Ionicons name="checkmark-circle" size={44} color={COLORS.primaryGreen} />
                </View>

                <Text style={[styles.statusTitle, { color: "#15803D" }]}>
                  ĐIỂM DANH THÀNH CÔNG
                </Text>

                {isFlagged ? (
                  <View style={styles.flaggedNoticePill}>
                    <Ionicons name="warning-outline" size={14} color="#C2410C" style={{ marginRight: 5 }} />
                    <Text style={styles.flaggedNoticeText}>
                      Tín hiệu GPS yếu • Đã ghi nhận ở trạng thái cần đối soát
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.subtitleText}>
                    {message || "Hệ thống đã xác thực vị trí & thiết bị và ghi nhận có mặt trên máy chủ."}
                  </Text>
                )}

                <View style={styles.detailCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Môn học</Text>
                    <Text style={styles.detailValue}>{title}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Phòng học</Text>
                    <Text style={styles.detailValue}>{roomName}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Thời gian</Text>
                    <Text style={styles.detailValueHighlight}>{displayTime}</Text>
                  </View>
                  {typeof distanceMeters === "number" && distanceMeters >= 0 ? (
                    <>
                      <View style={styles.detailDivider} />
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Khoảng cách GPS</Text>
                        <Text style={styles.detailValue}>~{roundedDistance}m so với tâm phòng</Text>
                      </View>
                    </>
                  ) : null}
                </View>
              </>
            ) : null}

            {/* 2. OUT OF BOUNDS STATE */}
            {status === "OUT_OF_BOUNDS" ? (
              <>
                <View style={[styles.iconCircle, styles.errorCircle]}>
                  <Ionicons name="location" size={36} color={COLORS.dangerRed} />
                </View>

                <Text style={[styles.statusTitle, { color: "#DC2626" }]}>
                  NGOÀI VÙNG ĐỊNH VỊ GPS
                </Text>

                <Text style={styles.subtitleText}>
                  {message || "Vị trí hiện tại của bạn đang vượt ra ngoài bán kính điểm danh của phòng học."}
                </Text>

                <View style={styles.distanceHighlightCard}>
                  <Text style={styles.distanceMetricLabel}>KHOẢNG CÁCH ĐO ĐƯỢC</Text>
                  <Text style={styles.distanceMetricValue}>{roundedDistance} mét</Text>
                  <Text style={styles.distanceMetricSub}>
                    {typeof radiusMeters === "number"
                      ? overflowMeters !== null
                        ? `Bán kính cho phép: ${radiusMeters}m (lệch ngoài +${overflowMeters}m)`
                        : `Bán kính cho phép của phòng ${roomName}: ${radiusMeters}m`
                      : `Phòng học: ${roomName}`}
                  </Text>
                </View>

                <View style={styles.tipBox}>
                  <Ionicons name="walk-outline" size={16} color="#991B1B" style={{ marginRight: 8, marginTop: 1 }} />
                  <Text style={styles.tipText}>
                    Hãy di chuyển vào bên trong phòng {roomName}, đứng gần cửa sổ nếu tín hiệu GPS yếu rồi bấm Thử lại.
                  </Text>
                </View>
              </>
            ) : null}

            {/* 3. DEVICE MISMATCH STATE */}
            {status === "DEVICE_MISMATCH" ? (
              <>
                <View style={[styles.iconCircle, styles.warningCircle]}>
                  <MaterialCommunityIcons name="cellphone-lock" size={36} color="#D97706" />
                </View>

                <Text style={[styles.statusTitle, { color: "#B45309" }]}>
                  SAI THIẾT BỊ ĐÃ LIÊN KẾT
                </Text>

                <Text style={styles.subtitleText}>
                  {message ||
                    "Tài khoản sinh viên đã được khóa chặt với một thiết bị phần cứng (Hardware UUID) khác để chống điểm danh hộ."}
                </Text>

                <View style={styles.detailCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Chính sách bảo mật</Text>
                    <Text style={styles.detailValue}>Khóa Hardware UUID (1 máy / 1 SV)</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Thiết bị hiện tại</Text>
                    <Text style={styles.detailValueMono}>{maskDeviceUuid(deviceUuid)}</Text>
                  </View>
                </View>

                <View style={[styles.tipBox, styles.tipBoxWarning]}>
                  <Ionicons name="shield-half-outline" size={16} color="#92400E" style={{ marginRight: 8, marginTop: 1 }} />
                  <Text style={[styles.tipText, { color: "#92400E" }]}>
                    Vui lòng sử dụng đúng điện thoại đã đăng ký ban đầu hoặc liên hệ Giảng viên phụ trách ca học để được hỗ trợ mở khóa.
                  </Text>
                </View>
              </>
            ) : null}

            {/* 4. OFFLINE QUEUED STATE */}
            {status === "OFFLINE_QUEUED" ? (
              <>
                <View style={[styles.iconCircle, styles.offlineCircle]}>
                  <Ionicons name="cloud-offline" size={36} color="#B45309" />
                </View>

                <Text style={[styles.statusTitle, { color: "#92400E" }]}>
                  ĐÃ LƯU NGOẠI TUYẾN
                </Text>

                <Text style={styles.subtitleText}>
                  {message ||
                    "Thiết bị tạm mất kết nối mạng. Bản ghi điểm danh đã được lưu an toàn vào Hàng đợi Ngoại tuyến (Offline Queue) và sẽ tự động đồng bộ ngay khi có mạng."}
                </Text>

                <View style={styles.detailCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Môn học</Text>
                    <Text style={styles.detailValue}>{title}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Phòng học</Text>
                    <Text style={styles.detailValue}>{roomName}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Giờ ghi nhận cục bộ</Text>
                    <Text style={styles.detailValue}>{displayTime}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Hàng đợi chờ gửi</Text>
                    <Text style={styles.offlineQueueBadgeText}>{pendingCount} bản ghi chưa đồng bộ</Text>
                  </View>
                </View>
              </>
            ) : null}
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actionsWrap}>
            {status === "OUT_OF_BOUNDS" && onRetry ? (
              <View style={styles.dualActionRow}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={onClose}
                  activeOpacity={0.85}
                >
                  <Text style={styles.secondaryButtonText}>Đóng</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={onRetry}
                  activeOpacity={0.88}
                >
                  <Ionicons name="refresh-outline" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.primaryButtonText}>Thử lại</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  status === "SUCCESS" && styles.primaryButtonSuccess,
                ]}
                onPress={onClose}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryButtonText}>
                  {status === "SUCCESS"
                    ? "Hoàn tất"
                    : status === "OFFLINE_QUEUED"
                    ? "Đã hiểu, chờ đồng bộ"
                    : "Đóng"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: "88%",
  },
  notch: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 16,
  },
  scrollWrap: {
    flexGrow: 0,
  },
  scrollContent: {
    alignItems: "center",
    paddingBottom: 8,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  successCircle: {
    backgroundColor: "#DCFCE7",
  },
  errorCircle: {
    backgroundColor: "#FEE2E2",
  },
  warningCircle: {
    backgroundColor: "#FEF3C7",
  },
  offlineCircle: {
    backgroundColor: "#FEF3C7",
  },
  statusTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    textAlign: "center",
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  subtitleText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textMuted,
    textAlign: "center",
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  flaggedNoticePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFEDD5",
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 14,
  },
  flaggedNoticeText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: "#C2410C",
    flexShrink: 1,
  },
  detailCard: {
    width: "100%",
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  detailLabel: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
    flexShrink: 0,
  },
  detailValue: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
    textAlign: "right",
    flex: 1,
    flexShrink: 1,
  },
  detailValueHighlight: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.primaryGreenDark,
    textAlign: "right",
    flex: 1,
  },
  detailValueMono: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: "#B45309",
    textAlign: "right",
    flex: 1,
  },
  offlineQueueBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: "#B45309",
    textAlign: "right",
    flex: 1,
  },
  detailDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 10,
  },
  distanceHighlightCard: {
    width: "100%",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    marginBottom: 12,
  },
  distanceMetricLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: "#B91C1C",
    marginBottom: 4,
  },
  distanceMetricValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    color: "#DC2626",
  },
  distanceMetricSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#991B1B",
    textAlign: "center",
    marginTop: 4,
  },
  tipBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF1F2",
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 8,
  },
  tipBoxWarning: {
    backgroundColor: "#FFFBEB",
  },
  tipText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 18,
    color: "#991B1B",
  },
  actionsWrap: {
    width: "100%",
    marginTop: 10,
  },
  dualActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 15,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#475569",
  },
  retryButton: {
    flex: 1.6,
    flexDirection: "row",
    backgroundColor: COLORS.cardDark,
    paddingVertical: 15,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButton: {
    width: "100%",
    backgroundColor: COLORS.cardDark,
    paddingVertical: 15,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonSuccess: {
    backgroundColor: COLORS.primaryGreenDark,
  },
  primaryButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: "#FFFFFF",
  },
});
