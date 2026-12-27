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
                  <Ionicons name="checkmark-circle" size={40} color={COLORS.primaryGreen} />
                </View>

                <Text style={styles.statusTitle}>Điểm danh thành công</Text>

                <Text style={styles.subtitleText}>
                  {isFlagged
                    ? "Đã ghi nhận có mặt ở trạng thái cần đối soát."
                    : "Đã ghi nhận có mặt trên hệ thống."}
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
                    <Text style={styles.detailLabel}>Thời gian</Text>
                    <Text style={styles.detailValueHighlight}>{displayTime}</Text>
                  </View>
                  {typeof distanceMeters === "number" && distanceMeters >= 0 ? (
                    <>
                      <View style={styles.detailDivider} />
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Khoảng cách</Text>
                        <Text style={styles.detailValue}>{roundedDistance} m</Text>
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
                  <Ionicons name="location" size={34} color={COLORS.dangerRed} />
                </View>

                <Text style={styles.statusTitle}>Ngoài phạm vi lớp học</Text>

                <Text style={styles.subtitleText}>
                  Hãy di chuyển vào phòng {roomName} rồi thử lại.
                </Text>

                <View style={styles.distanceHighlightCard}>
                  <Text style={styles.distanceMetricLabel}>Khoảng cách hiện tại</Text>
                  <Text style={styles.distanceMetricValue}>{roundedDistance} m</Text>
                  {typeof radiusMeters === "number" ? (
                    <Text style={styles.distanceMetricSub}>
                      Phạm vi cho phép: {radiusMeters} m
                    </Text>
                  ) : null}
                </View>
              </>
            ) : null}

            {/* 3. DEVICE MISMATCH STATE */}
            {status === "DEVICE_MISMATCH" ? (
              <>
                <View style={[styles.iconCircle, styles.warningCircle]}>
                  <MaterialCommunityIcons name="cellphone-lock" size={34} color="#D97706" />
                </View>

                <Text style={styles.statusTitle}>Sai thiết bị đăng ký</Text>

                <Text style={styles.subtitleText}>
                  Tài khoản này đã liên kết với thiết bị khác. Vui lòng dùng đúng điện thoại đã đăng ký hoặc liên hệ giảng viên.
                </Text>
              </>
            ) : null}

            {/* 4. OFFLINE QUEUED STATE */}
            {status === "OFFLINE_QUEUED" ? (
              <>
                <View style={[styles.iconCircle, styles.offlineCircle]}>
                  <Ionicons name="cloud-offline" size={34} color="#B45309" />
                </View>

                <Text style={styles.statusTitle}>Đã lưu ngoại tuyến</Text>

                <Text style={styles.subtitleText}>
                  Bản ghi sẽ tự động đồng bộ khi có kết nối mạng.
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
                    <Text style={styles.detailLabel}>Thời gian lưu</Text>
                    <Text style={styles.detailValue}>{displayTime}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Chờ đồng bộ</Text>
                    <Text style={styles.offlineQueueBadgeText}>{pendingCount} bản ghi</Text>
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
                style={styles.primaryButton}
                onPress={onClose}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryButtonText}>
                  {status === "SUCCESS" ? "Hoàn tất" : "Đóng"}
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
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
    textAlign: "center",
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
