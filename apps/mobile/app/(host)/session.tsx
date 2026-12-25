import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  AppState,
  type AppStateStatus,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { useRealtimeCountdown } from "../../src/hooks/useRealtimeCountdown";
import { useRealtimeNetworkSync } from "../../src/hooks/useRealtimeNetworkSync";
import { DelegationModal } from "../../src/components/DelegationModal";
import { CustomAlertModal } from "../../src/components/CustomAlertModal";
import {
  OfflineBanner,
  LoadingStateView,
  EmptyStateView,
  ErrorStateView,
} from "../../src/components/AppStateViews";
import {
  ApiClientError,
  delegationsApi,
  sessionsApi,
  type AttendanceRecordDTO,
  type AttendanceSummaryDTO,
  type SessionDTO,
  type SessionHeartbeatAlertDTO,
} from "../../src/services/realtimeApi";
import { track } from "../../src/services/monitoring";
import {
  savePendingCloseSessionId,
  clearPendingCloseSessionId,
} from "../../src/services/pendingSessionClose";
import { useSessionStore } from "../../src/stores/sessionStore";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

type StatusFilter = "ALL" | "VALID" | "FLAGGED" | "REJECTED";

function formatSessionCode(code?: string): string {
  if (!code) return "---  ---";
  const clean = code.replace(/\s+/g, "");
  if (clean.length === 6) {
    return `${clean.slice(0, 3)}  ${clean.slice(3)}`;
  }
  return clean;
}

function formatTimeShort(iso?: string | null): string {
  if (!iso) return "--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatTimeRange(startedAt?: string, endsAt?: string): string {
  if (!startedAt || !endsAt) return "Đang đồng bộ thời gian phiên";
  const s = new Date(startedAt);
  const e = new Date(endsAt);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "";
  const fmt = (d: Date) =>
    d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return `Mở phiên: ${fmt(s)} — ${fmt(e)}`;
}

function getAvatarInitial(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts[parts.length - 1][0]?.toUpperCase() || "?";
}

function getStatusBadgeConfig(status: string) {
  switch (status) {
    case "VALID":
      return {
        label: "Hợp lệ",
        bg: "#DCFCE7",
        text: "#15803D",
        dot: "#10B981",
        avatarBg: "#059669",
      };
    case "FLAGGED":
      return {
        label: "Cảnh báo",
        bg: "#FFEDD5",
        text: "#C2410C",
        dot: "#F97316",
        avatarBg: "#EA580C",
      };
    case "REJECTED":
      return {
        label: "Từ chối",
        bg: "#FEE2E2",
        text: "#DC2626",
        dot: "#EF4444",
        avatarBg: "#DC2626",
      };
    default:
      return {
        label: status,
        bg: "#F1F5F9",
        text: "#475569",
        dot: "#64748B",
        avatarBg: "#475569",
      };
  }
}

export default function ActiveSessionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    sessionId?: string;
    sessionCode?: string;
    title?: string;
    roomName?: string;
    duration?: string;
    endsAt?: string;
  }>();

  const token = useSessionStore((state) => state.token);
  const storeActiveSessionId = useSessionStore((state) => state.activeSessionId);
  const setActiveSession = useSessionStore((state) => state.setActiveSession);
  const { isOnline } = useRealtimeNetworkSync(null);

  const parsedParamId = params.sessionId ? Number(params.sessionId) : null;
  const initialSessionId =
    parsedParamId && Number.isInteger(parsedParamId) && parsedParamId > 0
      ? parsedParamId
      : storeActiveSessionId;

  const [sessionId, setSessionId] = useState<number | null>(initialSessionId);
  const [session, setSession] = useState<SessionDTO | null>(null);
  const [summary, setSummary] = useState<AttendanceSummaryDTO>({
    totalRecords: 0,
    validCount: 0,
    flaggedCount: 0,
    rejectedCount: 0,
  });
  const [attendances, setAttendances] = useState<AttendanceRecordDTO[]>([]);
  const [heartbeats, setHeartbeats] = useState<SessionHeartbeatAlertDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [isExtending, setIsExtending] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [isDelegationOpen, setIsDelegationOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isFullListModalOpen, setIsFullListModalOpen] = useState(false);
  const [isEndConfirmOpen, setIsEndConfirmOpen] = useState(false);
  const [isTimeUpOpen, setIsTimeUpOpen] = useState(false);
  const [alertModal, setAlertModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: "success" | "warning" | "danger" | "info";
  }>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  const isAppForegroundRef = useRef(true);

  const fetchSessionSnapshot = useCallback(
    async (options: { silent?: boolean; refreshing?: boolean } = {}) => {
      if (!token) {
        setIsInitialLoading(false);
        setIsRefreshing(false);
        setLoadError("Vui lòng đăng nhập tài khoản Giảng viên để theo dõi dữ liệu phiên thời gian thực.");
        return;
      }

      if (!options.silent && !options.refreshing) {
        setIsInitialLoading(true);
      }
      if (options.refreshing) {
        setIsRefreshing(true);
      }

      try {
        let targetId = sessionId;

        // Auto-discover active session if navigated without sessionId
        if (!targetId) {
          const activeResult = await sessionsApi.getActiveForHost(token);
          if (activeResult.activeSession) {
            targetId = activeResult.activeSession.id;
            setSessionId(targetId);
            setActiveSession(targetId, activeResult.activeSession.endsAt);
          } else {
            setSession(null);
            setAttendances([]);
            setHeartbeats([]);
            setLoadError(null);
            setIsInitialLoading(false);
            setIsRefreshing(false);
            return;
          }
        }

        const data = await sessionsApi.getAttendances(token, targetId);
        setSession(data.session);
        setSummary(data.summary);
        setAttendances(data.attendances);
        setHeartbeats(data.heartbeats);
        setLoadError(null);
        setLastSyncedAt(
          new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );

        if (data.session.status === "ACTIVE") {
          setActiveSession(data.session.id, data.session.endsAt);
        } else {
          setActiveSession(null);
        }
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Không thể đồng bộ dữ liệu phiên điểm danh từ máy chủ.";
        // Keep previously loaded data visible when offline or transient error during polling
        if (!options.silent || !session) {
          setLoadError(message);
        }
      } finally {
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [session, sessionId, setActiveSession, token]
  );

  // Initial fetch
  useEffect(() => {
    void fetchSessionSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sessionId]);

  // Track AppState so polling pauses in background and fires immediately on resume
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      const active = nextState === "active";
      isAppForegroundRef.current = active;
      if (active && token && sessionId) {
        void fetchSessionSnapshot({ silent: true });
      }
    });
    return () => subscription.remove();
  }, [fetchSessionSnapshot, sessionId, token]);

  // Realtime polling every 4 seconds while session is ACTIVE and online
  useEffect(() => {
    if (!token || !sessionId || session?.status === "CLOSED") {
      return;
    }

    const timer = setInterval(() => {
      if (isAppForegroundRef.current && isOnline) {
        void fetchSessionSnapshot({ silent: true });
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [fetchSessionSnapshot, isOnline, session?.status, sessionId, token]);

  const initialDuration = params.duration ? parseInt(params.duration, 10) : 15;
  const isSessionActive = session ? session.status === "ACTIVE" : true;

  const { formatted: timerFormatted } = useRealtimeCountdown({
    endsAt: session?.endsAt ?? (params.endsAt || undefined),
    initialMinutes: Number.isFinite(initialDuration) ? initialDuration : 15,
    active: Boolean((session || params.endsAt) && isSessionActive),
    onExpire: () => {
      setIsTimeUpOpen(true);
      void fetchSessionSnapshot({ silent: true });
    },
  });

  const handleCopyCode = async () => {
    const rawCode = session?.sessionCode;
    if (!rawCode) return;

    try {
      const globalNav = (globalThis as { navigator?: { clipboard?: { writeText?: (v: string) => Promise<void> } } }).navigator;
      if (globalNav?.clipboard?.writeText) {
        await globalNav.clipboard.writeText(rawCode);
      }
    } catch {
      // Clipboard API unavailable in some runtimes
    }

    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleAddFiveMinutes = async () => {
    if (!token || !session) return;
    setIsExtending(true);
    try {
      const updated = await sessionsApi.extend(token, session.id, 5);
      setSession(updated);
      setActiveSession(updated.id, updated.endsAt);
      setAlertModal({
        visible: true,
        title: "Đã gia hạn +5 phút",
        message: `Thời lượng phiên "${updated.title}" hiện là ${updated.durationMinutes} phút.`,
        type: "success",
      });
    } catch (err) {
      setAlertModal({
        visible: true,
        title: "Không thể gia hạn",
        message: err instanceof Error ? err.message : "Vui lòng thử lại sau.",
        type: "warning",
      });
    } finally {
      setIsExtending(false);
    }
  };

  const handleConfirmEndSession = async () => {
    setIsEndConfirmOpen(false);
    if (!token || !session) {
      setActiveSession(null);
      router.replace("/(host)");
      return;
    }

    setIsClosing(true);
    try {
      await sessionsApi.close(token, session.id);
      await clearPendingCloseSessionId();
      setActiveSession(null);
      router.replace("/(host)");
    } catch (err) {
      if ((err instanceof ApiClientError && err.isNetworkError) || !isOnline) {
        await savePendingCloseSessionId(session.id);
        setActiveSession(null);
        setAlertModal({
          visible: true,
          title: "Đã lưu yêu cầu đóng phiên",
          message:
            "Mất kết nối mạng lúc đóng phiên. Ứng dụng đã lưu trạng thái vào AsyncStorage và sẽ tự động đóng phiên trên máy chủ khi có mạng trở lại.",
          type: "warning",
        });
        setTimeout(() => {
          router.replace("/(host)");
        }, 1200);
      } else {
        setAlertModal({
          visible: true,
          title: "Không thể đóng phiên",
          message: err instanceof Error ? err.message : "Vui lòng thử lại sau.",
          type: "danger",
        });
      }
    } finally {
      setIsClosing(false);
    }
  };

  const handleDelegateConfirm = async (email: string, hours: number) => {
    if (!session) return;
    if (!token) {
      setAlertModal({
        visible: true,
        title: "Cần đăng nhập",
        message: "Vui lòng đăng nhập tài khoản Giảng viên để bàn giao quyền quản lý phiên.",
        type: "warning",
      });
      return;
    }
    try {
      const response = await delegationsApi.create(token, {
        sessionId: session.id,
        receiverEmail: email.trim().toLowerCase(),
        durationHours: hours,
      });
      track("delegation_created", { mode: "live" });
      setAlertModal({
        visible: true,
        title: "Ủy quyền thành công",
        message: `Đã bàn giao quyền quản lý phiên điểm danh này cho giảng viên ${response.receiverEmail} trong ${hours} giờ.`,
        type: "success",
      });
    } catch (err) {
      setAlertModal({
        visible: true,
        title: "Ủy quyền thất bại",
        message: err instanceof Error ? err.message : "Có lỗi khi kết nối ủy quyền",
        type: "danger",
      });
    }
  };

  const filteredAttendances = attendances.filter((record) =>
    statusFilter === "ALL" ? true : record.status === statusFilter
  );

  const visibleAttendances = filteredAttendances.slice(0, 8);
  const validPercentage =
    summary.totalRecords > 0
      ? Math.round((summary.validCount / summary.totalRecords) * 100)
      : 0;

  const displayTitle = session?.title || params.title || "Phiên điểm danh";
  const displayRoom = session?.roomName || params.roomName || "Đang tải phòng học";
  const formattedCode = formatSessionCode(session?.sessionCode);

  return (
    <View style={styles.hostSession__container_01} data-component="ActiveSessionScreen">
      {/* Header */}
      <View style={styles.hostSession__header_01}>
        <TouchableOpacity
          style={styles.hostSession__backButton_01}
          onPress={() => router.replace("/(host)")}
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textDark} />
        </TouchableOpacity>

        <Text style={styles.hostSession__headerTitle_01} numberOfLines={1}>
          {isSessionActive ? "Phiên điểm danh đang mở" : "Phiên điểm danh đã đóng"}
        </Text>

        <TouchableOpacity
          style={styles.hostSession__refreshBtn}
          onPress={() => void fetchSessionSnapshot({ refreshing: true })}
          accessibilityLabel="Làm mới dữ liệu"
        >
          <Ionicons name="refresh-outline" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.hostSession__scrollContent_01}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void fetchSessionSnapshot({ refreshing: true })}
            tintColor={COLORS.primaryGreenDark}
          />
        }
      >
        <OfflineBanner isOnline={isOnline} />

        {/* Unauthenticated State */}
        {!token ? (
          <ErrorStateView
            title="Cần đăng nhập Giảng viên"
            message="Phiên theo dõi thời gian thực yêu cầu tài khoản Giảng viên đã xác thực với cơ sở dữ liệu."
            retryLabel="Đăng nhập ngay"
            onRetry={() => router.replace("/(auth)/login")}
          />
        ) : isInitialLoading ? (
          <LoadingStateView message="Đang tải dữ liệu phiên & danh sách sinh viên..." skeletonCount={3} />
        ) : loadError && !session ? (
          <ErrorStateView
            title="Không thể tải phiên điểm danh"
            message={loadError}
            onRetry={() => void fetchSessionSnapshot()}
          />
        ) : !session ? (
          <EmptyStateView
            icon="radio-outline"
            title="Hiện chưa có phiên nào đang mở"
            description="Hãy quay lại danh sách ca học và bấm 'Bắt đầu ngay' để khởi chạy phiên điểm danh 1 chạm."
            actionLabel="Về trang quản lý ca học"
            onAction={() => router.replace("/(host)")}
          />
        ) : (
          <>
            {/* Inline Non-Blocking Refresh Error Banner */}
            {loadError ? (
              <View style={styles.inlineWarningBanner}>
                <Ionicons name="warning-outline" size={16} color="#B45309" style={{ marginRight: 8 }} />
                <Text style={styles.inlineWarningText}>{loadError}</Text>
                <TouchableOpacity onPress={() => void fetchSessionSnapshot({ refreshing: true })}>
                  <Text style={styles.inlineWarningRetry}>Thử lại</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Card 1: Course Info */}
            <View style={styles.hostSession__cardCourse_01}>
              <Text style={styles.hostSession__courseTitle_01}>{displayTitle}</Text>

              <View style={styles.hostSession__courseRow_01}>
                <View style={styles.hostSession__roomInfo_01}>
                  <MaterialCommunityIcons
                    name="door-sliding"
                    size={16}
                    color={COLORS.primaryGreenDark}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.hostSession__roomText_01}>{displayRoom}</Text>
                </View>

                <View
                  style={[
                    styles.hostSession__statusBadge_01,
                    !isSessionActive && styles.statusBadgeClosed,
                  ]}
                >
                  <View
                    style={[
                      styles.hostSession__greenDotSmall_01,
                      !isSessionActive && { backgroundColor: "#64748B" },
                    ]}
                  />
                  <Text
                    style={[
                      styles.hostSession__statusBadgeText_01,
                      !isSessionActive && { color: "#475569" },
                    ]}
                  >
                    {isSessionActive ? "Đang nhận diện" : "Đã kết thúc"}
                  </Text>
                </View>
              </View>

              <View style={styles.hostSession__timeInfo_01}>
                <Ionicons
                  name="time-outline"
                  size={15}
                  color={COLORS.textMuted}
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.hostSession__timeText_01}>
                  {formatTimeRange(session.startedAt, session.endsAt)}
                </Text>
              </View>
            </View>

            {/* Card 2: Deep Dark Session Card */}
            <View style={styles.hostSession__cardDark_01}>
              <View style={styles.hostSession__darkTopRow_01}>
                <View style={styles.hostSession__codeColumn_01}>
                  <Text style={styles.hostSession__codeLabel_01}>MÃ PHIÊN THỰC</Text>
                  <View style={styles.hostSession__codeDisplayRow_01}>
                    <Text style={styles.hostSession__codeText_01}>{formattedCode}</Text>
                    <TouchableOpacity
                      style={styles.hostSession__copyButton_01}
                      onPress={() => void handleCopyCode()}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={copiedCode ? "checkmark-outline" : "copy-outline"}
                        size={13}
                        color={copiedCode ? COLORS.primaryGreen : "#FFFFFF"}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={styles.hostSession__copyButtonText_01}>
                        {copiedCode ? "Đã chép" : "Chép"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.hostSession__qrExpandCard_01}
                  onPress={() => setIsQrModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="qrcode-scan" size={24} color="#FFFFFF" />
                  <Text style={styles.hostSession__qrExpandText_01}>Phóng to</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.hostSession__darkDivider_01} />

              <View style={styles.hostSession__darkBottomRow_01}>
                <View style={styles.hostSession__timerGroup_01}>
                  <View style={styles.hostSession__timerRing_01}>
                    <Ionicons name="hourglass-outline" size={16} color={COLORS.primaryGreen} />
                  </View>
                  <View style={styles.hostSession__timerTextGroup_01}>
                    <Text style={styles.hostSession__timerLabel_01}>Thời gian còn lại</Text>
                    <Text style={styles.hostSession__timerDigits_01}>
                      {isSessionActive ? timerFormatted : "00:00"}
                    </Text>
                  </View>
                </View>

                {isSessionActive ? (
                  <TouchableOpacity
                    style={styles.hostSession__addTimeButton_01}
                    onPress={() => void handleAddFiveMinutes()}
                    disabled={isExtending}
                    activeOpacity={0.8}
                  >
                    {isExtending ? (
                      <ActivityIndicator size="small" color={COLORS.primaryGreen} />
                    ) : (
                      <>
                        <Ionicons
                          name="add-circle-outline"
                          size={15}
                          color={COLORS.primaryGreen}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={styles.hostSession__addTimeButtonText_01}>+ 5 phút</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Feature Cards Row */}
            <View style={styles.hostSession__shieldsRow_01}>
              <View style={styles.hostSession__shieldCard_01}>
                <View style={styles.hostSession__shieldBadgeGreen_01}>
                  <Ionicons name="navigate-outline" size={16} color={COLORS.primaryGreenDark} />
                </View>
                <View style={styles.hostSession__shieldTextGroup_01}>
                  <Text style={styles.hostSession__shieldLabel_01}>GPS Geofence</Text>
                  <View style={styles.hostSession__shieldValueRow_01}>
                    <View style={styles.hostSession__greenDotSmall_01} />
                    <Text style={styles.hostSession__shieldValue_01}>{session.radiusMeters}m</Text>
                  </View>
                </View>
              </View>

              <View style={styles.hostSession__shieldCard_02}>
                <View style={styles.hostSession__shieldBadgeGray_01}>
                  <MaterialIcons name="fingerprint" size={18} color={COLORS.textMuted} />
                </View>
                <View style={styles.hostSession__shieldTextGroup_02}>
                  <Text style={styles.hostSession__shieldLabel_02}>Khóa thiết bị</Text>
                  <View style={styles.hostSession__shieldValueRow_02}>
                    <View style={styles.hostSession__greenDotSmall_01} />
                    <Text style={styles.hostSession__shieldValue_02}>1 máy / 1 SV</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Heartbeat Alerts Card (Low Battery / Poor Network from Student Devices) */}
            {heartbeats.length > 0 ? (
              <View style={styles.heartbeatCard}>
                <View style={styles.heartbeatHeader}>
                  <View style={styles.heartbeatTitleRow}>
                    <Ionicons name="pulse-outline" size={18} color="#C2410C" style={{ marginRight: 6 }} />
                    <Text style={styles.heartbeatTitle}>
                      Cảnh báo Heartbeat ({heartbeats.length})
                    </Text>
                  </View>
                  <Text style={styles.heartbeatSubtitle}>Pin yếu / Mạng yếu</Text>
                </View>

                <View style={styles.heartbeatList}>
                  {heartbeats.map((hb) => (
                    <View key={`hb-${hb.guestId}-${hb.receivedAt}`} style={styles.heartbeatItem}>
                      <View style={styles.heartbeatItemTop}>
                        <Text style={styles.heartbeatName}>{hb.guestName}</Text>
                        <Text style={styles.heartbeatTime}>{formatTimeShort(hb.receivedAt)}</Text>
                      </View>
                      <View style={styles.heartbeatPillsRow}>
                        {typeof hb.batteryLevel === "number" ? (
                          <View style={styles.hbBadgeRed}>
                            <Ionicons name="battery-dead-outline" size={12} color="#B91C1C" style={{ marginRight: 4 }} />
                            <Text style={styles.hbBadgeRedText}>Pin {hb.batteryLevel}%</Text>
                          </View>
                        ) : null}
                        <View style={styles.hbBadgeAmber}>
                          <Ionicons name="wifi-outline" size={12} color="#B45309" style={{ marginRight: 4 }} />
                          <Text style={styles.hbBadgeAmberText}>
                            {hb.networkState === "OFFLINE"
                              ? "Mất mạng"
                              : hb.networkState === "POOR"
                              ? "Mạng yếu"
                              : "Trực tuyến"}
                          </Text>
                        </View>
                      </View>
                      {hb.note ? <Text style={styles.heartbeatNote}>{hb.note}</Text> : null}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Card 3: Live Attendance Feed (Real DB Data) */}
            <View style={styles.hostSession__cardAttendance_01}>
              <View style={styles.attTopRow}>
                <Text style={styles.hostSession__attLabel_01}>TIẾN ĐỘ ĐIỂM DANH THỜI GIAN THỰC</Text>
                {lastSyncedAt ? (
                  <Text style={styles.syncTimeLabel}>Cập nhật {lastSyncedAt}</Text>
                ) : null}
              </View>

              {/* Stats & Percentage */}
              <View style={styles.hostSession__statsRow_01}>
                <View style={styles.hostSession__statsCountGroup_01}>
                  <Text style={styles.hostSession__statsNumber_01}>{summary.validCount}</Text>
                  <Text style={styles.hostSession__statsTotal_01}>
                    hợp lệ / {summary.totalRecords} lượt ghi nhận
                  </Text>
                </View>
                <Text style={styles.hostSession__percentageText_01}>{validPercentage}%</Text>
              </View>

              {/* Progress Bar */}
              <View style={styles.hostSession__progressTrack_01}>
                <View
                  style={[
                    styles.hostSession__progressBar_01,
                    { width: `${Math.min(100, Math.max(0, validPercentage))}%` },
                  ]}
                />
              </View>

              {/* 3-Status Breakdown Pills */}
              <View style={styles.statusSummaryRow}>
                <View style={[styles.statusSummaryChip, { backgroundColor: "#ECFDF5" }]}>
                  <View style={[styles.statusDot, { backgroundColor: "#10B981" }]} />
                  <Text style={[styles.statusSummaryText, { color: "#15803D" }]}>
                    Hợp lệ: {summary.validCount}
                  </Text>
                </View>

                <View style={[styles.statusSummaryChip, { backgroundColor: "#FFF7ED" }]}>
                  <View style={[styles.statusDot, { backgroundColor: "#F97316" }]} />
                  <Text style={[styles.statusSummaryText, { color: "#C2410C" }]}>
                    Cảnh báo: {summary.flaggedCount}
                  </Text>
                </View>

                <View style={[styles.statusSummaryChip, { backgroundColor: "#FEF2F2" }]}>
                  <View style={[styles.statusDot, { backgroundColor: "#EF4444" }]} />
                  <Text style={[styles.statusSummaryText, { color: "#DC2626" }]}>
                    Từ chối: {summary.rejectedCount}
                  </Text>
                </View>
              </View>

              {/* Filter Tabs */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterTabsRow}
              >
                {(
                  [
                    { key: "ALL", label: `Tất cả (${summary.totalRecords})` },
                    { key: "VALID", label: `Hợp lệ (${summary.validCount})` },
                    { key: "FLAGGED", label: `Cảnh báo (${summary.flaggedCount})` },
                    { key: "REJECTED", label: `Từ chối (${summary.rejectedCount})` },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={[styles.filterPill, active && styles.filterPillActive]}
                      onPress={() => setStatusFilter(tab.key)}
                    >
                      <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Live Subheader */}
              <View style={styles.hostSession__feedHeader_01}>
                <Text style={styles.hostSession__feedTitle_01}>Danh sách ghi nhận</Text>
                <Text style={styles.hostSession__feedSubtitle_01}>
                  {isSessionActive ? "Tự làm mới mỗi 4 giây" : "Phiên đã chốt"}
                </Text>
              </View>

              {/* Real Student Records or Empty State */}
              {visibleAttendances.length === 0 ? (
                <View style={styles.emptyFeedBox}>
                  <Ionicons name="people-outline" size={28} color={COLORS.textSubtle} style={{ marginBottom: 8 }} />
                  <Text style={styles.emptyFeedTitle}>
                    {summary.totalRecords === 0
                      ? "Chưa có sinh viên nào điểm danh"
                      : "Không có bản ghi ở trạng thái này"}
                  </Text>
                  <Text style={styles.emptyFeedDesc}>
                    {summary.totalRecords === 0
                      ? `Hãy đọc mã phiên ${formattedCode} để sinh viên bấm Điểm danh 1 chạm. Danh sách sẽ tự động cập nhật ngay khi có sinh viên gửi lên.`
                      : "Chọn bộ lọc khác để xem đầy đủ các lượt điểm danh của lớp."}
                  </Text>
                </View>
              ) : (
                <View style={styles.hostSession__studentsList_01}>
                  {visibleAttendances.map((record) => {
                    const badge = getStatusBadgeConfig(record.status);
                    return (
                      <View key={`att-${record.id}`} style={styles.hostSession__studentItem_01}>
                        <View
                          style={[
                            styles.hostSession__studentAvatar_01,
                            { backgroundColor: badge.avatarBg },
                          ]}
                        >
                          <Text style={styles.hostSession__avatarText_01}>
                            {getAvatarInitial(record.guest.fullName)}
                          </Text>
                        </View>

                        <View style={styles.hostSession__studentInfo_01}>
                          <Text style={styles.hostSession__studentName_01}>
                            {record.guest.fullName}
                          </Text>
                          <Text style={styles.hostSession__studentMeta_01} numberOfLines={1}>
                            {record.guest.email}
                          </Text>
                          <View style={styles.studentDetailTags}>
                            <Text style={styles.studentDistanceText}>
                              GPS ~{Math.round(record.distanceMeters)}m
                            </Text>
                            {record.isOfflineSync ? (
                              <View style={styles.offlineTagPill}>
                                <Text style={styles.offlineTagText}>Offline Sync</Text>
                              </View>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.recordRightColumn}>
                          <View style={[styles.statusTagPill, { backgroundColor: badge.bg }]}>
                            <View style={[styles.statusTagDot, { backgroundColor: badge.dot }]} />
                            <Text style={[styles.statusTagText, { color: badge.text }]}>
                              {badge.label}
                            </Text>
                          </View>
                          <Text style={styles.recordTimeText}>
                            {formatTimeShort(record.checkedInAt)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Full Attendance List CTA */}
              {attendances.length > 0 ? (
                <TouchableOpacity
                  style={styles.hostSession__absentButton_01}
                  onPress={() => setIsFullListModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="list-outline"
                    size={16}
                    color={COLORS.textDark}
                    style={{ marginRight: 8 }}
                  />
                  <Text style={styles.hostSession__absentButtonText_01}>
                    Xem toàn bộ {attendances.length} lượt ghi nhận
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* End Session Button */}
            {isSessionActive ? (
              <TouchableOpacity
                style={styles.hostSession__endButton_01}
                onPress={() => setIsEndConfirmOpen(true)}
                disabled={isClosing}
                activeOpacity={0.88}
              >
                {isClosing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="square"
                      size={14}
                      color={COLORS.dangerRed}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.hostSession__endButtonText_01}>
                      KẾT THÚC PHIÊN ĐIỂM DANH
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.hostSession__endButton_01}
                onPress={() => router.replace("/(host)")}
                activeOpacity={0.88}
              >
                <Text style={styles.hostSession__endButtonText_01}>QUAY LẠI TRANG QUẢN LÝ</Text>
              </TouchableOpacity>
            )}

            {/* Delegation Action Link */}
            {isSessionActive ? (
              <TouchableOpacity
                style={styles.hostSession__delegateLink_01}
                onPress={() => setIsDelegationOpen(true)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="swap-horizontal"
                  size={16}
                  color={COLORS.textMuted}
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.hostSession__delegateLinkText_01}>
                  Bàn giao quyền phiên cho trợ giảng / GV dạy thay
                </Text>
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* QR Code Fullscreen Modal */}
      <Modal visible={isQrModalOpen} transparent animationType="fade">
        <View style={styles.hostSession__modalOverlay_01}>
          <View style={styles.hostSession__qrModalCard_01}>
            <View style={styles.hostSession__modalHeader_01}>
              <Text style={styles.hostSession__qrModalTitle_01}>Mã Phiên Điểm Danh</Text>
              <TouchableOpacity onPress={() => setIsQrModalOpen(false)}>
                <Ionicons name="close-circle-outline" size={26} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.hostSession__qrBox_01}>
              <MaterialCommunityIcons name="qrcode" size={180} color={COLORS.cardDark} />
            </View>

            <Text style={styles.hostSession__qrModalCode_01}>{formattedCode}</Text>
            <Text style={styles.hostSession__qrModalSub_01}>
              Sinh viên mở QuickAttend, chọn ca &quot;{displayTitle}&quot; hoặc nhập mã phiên {session?.sessionCode || ""} để điểm danh tức thì.
            </Text>
          </View>
        </View>
      </Modal>

      {/* Full Attendance List Modal (Real Data) */}
      <Modal visible={isFullListModalOpen} transparent animationType="slide">
        <View style={styles.hostSession__modalOverlay_02}>
          <View style={styles.hostSession__absentModalCard_01}>
            <View style={styles.hostSession__modalHeader_02}>
              <Text style={styles.hostSession__absentModalTitle_01}>
                Danh sách điểm danh ({attendances.length})
              </Text>
              <TouchableOpacity onPress={() => setIsFullListModalOpen(false)}>
                <Ionicons name="close-circle-outline" size={26} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <FlatList
              data={attendances}
              keyExtractor={(item) => String(item.id)}
              showsVerticalScrollIndicator={false}
              renderItem={({ item, index }) => {
                const badge = getStatusBadgeConfig(item.status);
                return (
                  <View style={styles.hostSession__absentItem_01}>
                    <View style={styles.hostSession__absentIndexBadge_01}>
                      <Text style={styles.hostSession__absentIndexText_01}>{index + 1}</Text>
                    </View>
                    <View style={styles.hostSession__absentInfo_01}>
                      <Text style={styles.hostSession__absentName_01}>{item.guest.fullName}</Text>
                      <Text style={styles.hostSession__absentId_01}>
                        {item.guest.email} • ~{Math.round(item.distanceMeters)}m • {formatTimeShort(item.checkedInAt)}
                      </Text>
                    </View>
                    <View style={[styles.statusTagPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusTagText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Delegation Modal */}
      <DelegationModal
        visible={isDelegationOpen}
        onClose={() => setIsDelegationOpen(false)}
        onDelegate={handleDelegateConfirm}
        targetTitle={displayTitle}
      />

      {/* End Session Confirmation */}
      <CustomAlertModal
        visible={isEndConfirmOpen}
        onClose={() => setIsEndConfirmOpen(false)}
        onConfirm={() => void handleConfirmEndSession()}
        title="Xác nhận kết thúc"
        message="Bạn có chắc chắn muốn chốt danh sách và đóng phiên điểm danh này?"
        type="danger"
        confirmText="Kết thúc ngay"
        cancelText="Hủy"
      />

      {/* Time Up Alert */}
      <CustomAlertModal
        visible={isTimeUpOpen}
        onClose={() => {
          setIsTimeUpOpen(false);
          setActiveSession(null);
          router.replace("/(host)");
        }}
        title="Hết giờ điểm danh"
        message="Phiên điểm danh đã tự động đóng khi hết thời lượng quy định."
        type="warning"
        confirmText="Về trang chủ"
      />

      {/* General Alert */}
      <CustomAlertModal
        visible={alertModal.visible}
        onClose={() => setAlertModal((prev) => ({ ...prev, visible: false }))}
        title={alertModal.title}
        message={alertModal.message}
        type={alertModal.type}
        confirmText="Đóng"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hostSession__container_01: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  hostSession__header_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 52,
    paddingBottom: 14,
    backgroundColor: "#F8FAFC",
    gap: 8,
  },
  hostSession__backButton_01: {
    padding: 6,
  },
  hostSession__headerTitle_01: {
    flex: 1,
    textAlign: "center",
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: COLORS.textDark,
  },
  hostSession__refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  hostSession__scrollContent_01: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 42,
    gap: 14,
  },
  inlineWarningBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineWarningText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#92400E",
  },
  inlineWarningRetry: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: "#B45309",
    marginLeft: 8,
  },
  hostSession__cardCourse_01: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  hostSession__courseTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 19,
    lineHeight: 26,
    color: COLORS.textDark,
    marginBottom: 8,
  },
  hostSession__courseRow_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  hostSession__roomInfo_01: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
  },
  hostSession__roomText_01: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
    flexShrink: 1,
  },
  hostSession__statusBadge_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statusBadgeClosed: {
    backgroundColor: "#F1F5F9",
  },
  hostSession__greenDotSmall_01: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primaryGreen,
    marginRight: 6,
  },
  hostSession__statusBadgeText_01: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: "#15803D",
  },
  hostSession__timeInfo_01: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  hostSession__timeText_01: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  hostSession__cardDark_01: {
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.xxl,
    padding: 20,
    shadowColor: "#000000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  hostSession__darkTopRow_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  hostSession__codeColumn_01: {
    flex: 1,
  },
  hostSession__codeLabel_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textSubtle,
    letterSpacing: 0.6,
  },
  hostSession__codeDisplayRow_01: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 4,
    gap: 10,
  },
  hostSession__codeText_01: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    color: "#FFFFFF",
    letterSpacing: 1.5,
  },
  hostSession__copyButton_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  hostSession__copyButtonText_01: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#FFFFFF",
  },
  hostSession__qrExpandCard_01: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  hostSession__qrExpandText_01: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.textSubtle,
    marginTop: 4,
  },
  hostSession__darkDivider_01: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    marginVertical: 16,
  },
  hostSession__darkBottomRow_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  hostSession__timerGroup_01: {
    flexDirection: "row",
    alignItems: "center",
  },
  hostSession__timerRing_01: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    borderWidth: 2.5,
    borderColor: COLORS.primaryGreen,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  hostSession__timerTextGroup_01: {
    justifyContent: "center",
  },
  hostSession__timerLabel_01: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.textSubtle,
  },
  hostSession__timerDigits_01: {
    fontFamily: FONTS.bold,
    fontSize: 19,
    color: "#FFFFFF",
    marginTop: 1,
  },
  hostSession__addTimeButton_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  hostSession__addTimeButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.primaryGreen,
  },
  hostSession__shieldsRow_01: {
    flexDirection: "row",
    gap: 10,
  },
  hostSession__shieldCard_01: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.lg,
    padding: 13,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hostSession__shieldBadgeGreen_01: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: "#E6F4EA",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  hostSession__shieldTextGroup_01: {
    flex: 1,
  },
  hostSession__shieldLabel_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  hostSession__shieldValueRow_01: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  hostSession__shieldValue_01: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
  },
  hostSession__shieldCard_02: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.lg,
    padding: 13,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hostSession__shieldBadgeGray_01: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  hostSession__shieldTextGroup_02: {
    flex: 1,
  },
  hostSession__shieldLabel_02: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  hostSession__shieldValueRow_02: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  hostSession__shieldValue_02: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
  },
  heartbeatCard: {
    backgroundColor: "#FFF7ED",
    borderRadius: RADIUS.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: "#FDBA74",
  },
  heartbeatHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  heartbeatTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  heartbeatTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#9A3412",
  },
  heartbeatSubtitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: "#C2410C",
  },
  heartbeatList: {
    gap: 8,
  },
  heartbeatItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  heartbeatItemTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  heartbeatName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
    flex: 1,
  },
  heartbeatTime: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  heartbeatPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  hbBadgeRed: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  hbBadgeRedText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: "#B91C1C",
  },
  hbBadgeAmber: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  hbBadgeAmberText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: "#B45309",
  },
  heartbeatNote: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 5,
  },
  hostSession__cardAttendance_01: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  attTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  hostSession__attLabel_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  syncTimeLabel: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.primaryGreenDark,
  },
  hostSession__statsRow_01: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: 6,
    marginBottom: 10,
  },
  hostSession__statsCountGroup_01: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    flex: 1,
    gap: 5,
  },
  hostSession__statsNumber_01: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    color: COLORS.textDark,
  },
  hostSession__statsTotal_01: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  hostSession__percentageText_01: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.primaryGreen,
  },
  hostSession__progressTrack_01: {
    height: 7,
    backgroundColor: "#F1F5F9",
    borderRadius: RADIUS.full,
    overflow: "hidden",
    marginBottom: 14,
  },
  hostSession__progressBar_01: {
    height: "100%",
    backgroundColor: COLORS.primaryGreen,
    borderRadius: RADIUS.full,
  },
  statusSummaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  statusSummaryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  statusSummaryText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  filterTabsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: "#F1F5F9",
  },
  filterPillActive: {
    backgroundColor: COLORS.cardDark,
  },
  filterPillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: "#475569",
  },
  filterPillTextActive: {
    color: "#FFFFFF",
  },
  hostSession__feedHeader_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  hostSession__feedTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
  },
  hostSession__feedSubtitle_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  emptyFeedBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  emptyFeedTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
    textAlign: "center",
    marginBottom: 4,
  },
  emptyFeedDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  hostSession__studentsList_01: {
    gap: 10,
    marginBottom: 14,
  },
  hostSession__studentItem_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.md,
    padding: 11,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hostSession__studentAvatar_01: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  hostSession__avatarText_01: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  hostSession__studentInfo_01: {
    flex: 1,
    marginRight: 8,
  },
  hostSession__studentName_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
  },
  hostSession__studentMeta_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  studentDetailTags: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  studentDistanceText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: "#475569",
  },
  offlineTagPill: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  offlineTagText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: "#B45309",
  },
  recordRightColumn: {
    alignItems: "flex-end",
    gap: 4,
  },
  statusTagPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  statusTagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  statusTagText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
  },
  recordTimeText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  hostSession__absentButton_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: RADIUS.full,
    paddingVertical: 12,
  },
  hostSession__absentButtonText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: COLORS.textDark,
  },
  hostSession__endButton_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.full,
    paddingVertical: 16,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  hostSession__endButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#FFFFFF",
    letterSpacing: 0.6,
  },
  hostSession__delegateLink_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  hostSession__delegateLinkText_01: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  hostSession__modalOverlay_01: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  hostSession__qrModalCard_01: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: "center",
  },
  hostSession__modalHeader_01: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  hostSession__qrModalTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
  },
  hostSession__qrBox_01: {
    padding: 16,
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
  },
  hostSession__qrModalCode_01: {
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    color: COLORS.textDark,
    letterSpacing: 2,
    marginBottom: 8,
  },
  hostSession__qrModalSub_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  hostSession__modalOverlay_02: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  hostSession__absentModalCard_01: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: 20,
    maxHeight: "78%",
  },
  hostSession__modalHeader_02: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  hostSession__absentModalTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: COLORS.textDark,
  },
  hostSession__absentItem_01: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 8,
  },
  hostSession__absentIndexBadge_01: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  hostSession__absentIndexText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  hostSession__absentInfo_01: {
    flex: 1,
  },
  hostSession__absentName_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
  },
  hostSession__absentId_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
  },
});
