import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { FONTS, COLORS, RADIUS } from "../theme/typography";

export interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount?: number;
  isSyncing?: boolean;
  onSyncPress?: () => void;
}

export function OfflineBanner({
  isOnline,
  pendingCount = 0,
  isSyncing = false,
  onSyncPress,
}: OfflineBannerProps) {
  if (isOnline && pendingCount === 0) {
    return null;
  }

  const isOfflineMode = !isOnline;

  return (
    <View
      style={[
        styles.offlineBanner,
        isOfflineMode ? styles.offlineBannerWarning : styles.offlineBannerSync,
      ]}
      accessibilityRole="alert"
    >
      <View style={styles.offlineBannerLeft}>
        <Ionicons
          name={isOfflineMode ? "cloud-offline-outline" : "cloud-upload-outline"}
          size={18}
          color={isOfflineMode ? "#B45309" : "#0369A1"}
          style={{ marginRight: 8 }}
        />
        <Text
          style={[
            styles.offlineBannerText,
            { color: isOfflineMode ? "#92400E" : "#0369A1" },
          ]}
        >
          {isOfflineMode
            ? pendingCount > 0
              ? `Đang ngoại tuyến • ${pendingCount} bản ghi chờ đồng bộ`
              : "Đang mất kết nối mạng — dữ liệu điểm danh sẽ được lưu ngoại tuyến"
            : isSyncing
            ? `Đang đồng bộ ${pendingCount} bản ghi lên máy chủ...`
            : `Có mạng trở lại • ${pendingCount} bản ghi chờ đồng bộ`}
        </Text>
      </View>

      {!isOfflineMode && pendingCount > 0 && onSyncPress ? (
        <TouchableOpacity
          style={styles.syncNowChip}
          onPress={onSyncPress}
          disabled={isSyncing}
          activeOpacity={0.8}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.syncNowChipText}>Đồng bộ</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export interface LoadingStateViewProps {
  message?: string;
  skeletonCount?: number;
}

export function LoadingStateView({
  message = "Đang tải dữ liệu...",
  skeletonCount = 2,
}: LoadingStateViewProps) {
  return (
    <View style={styles.loadingContainer}>
      <View style={styles.loadingHeaderRow}>
        <ActivityIndicator size="small" color={COLORS.primaryGreenDark} />
        <Text style={styles.loadingMessage}>{message}</Text>
      </View>

      {Array.from({ length: skeletonCount }).map((_, idx) => (
        <View key={`skeleton-${idx}`} style={styles.skeletonCard}>
          <View style={styles.skeletonLineWide} />
          <View style={styles.skeletonLineMedium} />
          <View style={styles.skeletonPillsRow}>
            <View style={styles.skeletonPill} />
            <View style={styles.skeletonPill} />
          </View>
          <View style={styles.skeletonButton} />
        </View>
      ))}
    </View>
  );
}

export interface EmptyStateViewProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyStateView({
  icon = "folder-open-outline",
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateViewProps) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.emptyIconCircle}>
        <Ionicons name={icon} size={28} color={COLORS.primaryGreenDark} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateDescription}>{description}</Text>

      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.primaryActionButton} onPress={onAction} activeOpacity={0.85}>
          <Text style={styles.primaryActionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export interface ErrorStateViewProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorStateView({
  title = "Không thể tải dữ liệu",
  message,
  retryLabel = "Thử lại",
  onRetry,
}: ErrorStateViewProps) {
  return (
    <View style={[styles.stateCard, styles.errorCardBorder]}>
      <View style={styles.errorIconCircle}>
        <Ionicons name="alert-circle-outline" size={28} color={COLORS.dangerRed} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateDescription}>{message}</Text>

      {onRetry ? (
        <TouchableOpacity style={styles.retryActionButton} onPress={onRetry} activeOpacity={0.85}>
          <Ionicons name="refresh-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.primaryActionText}>{retryLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    marginBottom: 14,
    borderWidth: 1,
    gap: 10,
  },
  offlineBannerWarning: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
  },
  offlineBannerSync: {
    backgroundColor: "#E0F2FE",
    borderColor: "#BAE6FD",
  },
  offlineBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  offlineBannerText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  syncNowChip: {
    backgroundColor: "#0284C7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  syncNowChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: "#FFFFFF",
  },
  loadingContainer: {
    gap: 14,
    paddingVertical: 8,
  },
  loadingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 4,
  },
  loadingMessage: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  skeletonCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    gap: 12,
  },
  skeletonLineWide: {
    height: 18,
    width: "72%",
    borderRadius: 8,
    backgroundColor: "#E2E8F0",
  },
  skeletonLineMedium: {
    height: 13,
    width: "48%",
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
  },
  skeletonPillsRow: {
    flexDirection: "row",
    gap: 8,
  },
  skeletonPill: {
    height: 26,
    width: 84,
    borderRadius: RADIUS.full,
    backgroundColor: "#F1F5F9",
  },
  skeletonButton: {
    height: 44,
    width: "100%",
    borderRadius: RADIUS.full,
    backgroundColor: "#E2E8F0",
    marginTop: 4,
  },
  stateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    paddingHorizontal: 22,
    paddingVertical: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  errorCardBorder: {
    borderColor: "#FECACA",
    backgroundColor: "#FFFBFB",
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  errorIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  stateTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
    textAlign: "center",
    marginBottom: 6,
  },
  stateDescription: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  primaryActionButton: {
    marginTop: 18,
    backgroundColor: COLORS.cardDark,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  retryActionButton: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.dangerRed,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  primaryActionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: "#FFFFFF",
  },
});
