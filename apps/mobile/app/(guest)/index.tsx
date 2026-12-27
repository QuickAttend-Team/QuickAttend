import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  ScrollView,
  RefreshControl,
  Linking,
  Platform,
  type TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocation, type LocationCoordinates } from "../../src/hooks/useLocation";
import {
  enqueueRealtimeOfflineCheckIn,
  useRealtimeNetworkSync,
} from "../../src/hooks/useRealtimeNetworkSync";
import { track } from "../../src/services/monitoring";
import { getHardwareDeviceIdentifier, type DeviceInfo } from "../../src/services/deviceBinding";
import {
  ApiClientError,
  attendanceApi,
  sessionsApi,
  type GuestActiveSessionDTO,
} from "../../src/services/realtimeApi";
import { useSessionStore } from "../../src/stores/sessionStore";
import { CustomAlertModal } from "../../src/components/CustomAlertModal";
import {
  FeedbackBottomSheet,
  type FeedbackSheetStatus,
} from "../../src/components/FeedbackBottomSheet";
import {
  OfflineBanner,
  LoadingStateView,
  EmptyStateView,
  ErrorStateView,
} from "../../src/components/AppStateViews";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

function formatVietnameseDateUpper(): string {
  const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${days[now.getDay()]}, ${dd}/${mm}`;
}

function formatRoomLabel(roomName: string): string {
  return roomName.replace(/^Phòng\s+/i, "").trim();
}

function formatSessionCode(code: string): string {
  const clean = code.replace(/\s+/g, "");
  if (clean.length === 6) {
    return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  }
  return clean;
}

function formatSessionWindow(startedAt: string, endsAt: string): string {
  const s = new Date(startedAt);
  const e = new Date(endsAt);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "Đang mở";
  const fmt = (d: Date) => d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return `${fmt(s)} — ${fmt(e)}`;
}

function maskUuid(uuid?: string): string {
  if (!uuid) return "Đang đọc...";
  if (uuid.length <= 12) return uuid;
  return `${uuid.slice(0, 6)}•••${uuid.slice(-4)}`;
}

interface FeedbackState {
  visible: boolean;
  status: FeedbackSheetStatus;
  title: string;
  roomName: string;
  distanceMeters?: number;
  radiusMeters?: number;
  timestamp?: string;
  deviceUuid?: string;
  pendingCount?: number;
  isFlagged?: boolean;
  message?: string;
}

export default function GuestAttendanceScreen() {
  const router = useRouter();
  const token = useSessionStore((state) => state.token);
  const user = useSessionStore((state) => state.user);
  const clearSession = useSessionStore((state) => state.clearSession);

  const { getCurrentLocation, coords: cachedGps, loading: gpsLoading, error: gpsError } = useLocation();

  const [sessions, setSessions] = useState<GuestActiveSessionDTO[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [sessionCodeFilter, setSessionCodeFilter] = useState("");
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [liveCoords, setLiveCoords] = useState<LocationCoordinates | null>(null);

  const [isLoadingSessions, setIsLoadingSessions] = useState(Boolean(token));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isVerifying, setIsVerifying] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isSendingHeartbeat, setIsSendingHeartbeat] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const [feedback, setFeedback] = useState<FeedbackState>({
    visible: false,
    status: "SUCCESS",
    title: "",
    roomName: "",
  });

  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: "success" | "warning" | "danger" | "info";
    confirmText?: string;
    cancelText?: string;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  const loadActiveSessions = useCallback(
    async (options: { refreshing?: boolean; silent?: boolean; code?: string } = {}) => {
      if (!token) {
        setIsLoadingSessions(false);
        setIsRefreshing(false);
        setLoadError(null);
        return;
      }

      if (options.refreshing) {
        setIsRefreshing(true);
      } else if (!options.silent) {
        setIsLoadingSessions(true);
      }

      try {
        const queryCode = options.code !== undefined ? options.code : sessionCodeFilter;
        const result = await sessionsApi.getActiveForGuest(token, queryCode || undefined);
        setSessions(result.sessions);
        setSelectedSessionId((prev) => {
          if (prev && result.sessions.some((s) => s.id === prev)) {
            return prev;
          }
          return result.sessions[0]?.id ?? null;
        });
        setLoadError(null);
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          await clearSession();
          router.replace("/(auth)/login");
          return;
        }
        if (!options.silent) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách phiên điểm danh đang mở."
          );
        }
      } finally {
        setIsLoadingSessions(false);
        setIsRefreshing(false);
      }
    },
    [clearSession, router, sessionCodeFilter, token]
  );

  const { isOnline, pendingCount, isSyncing, syncNow, refreshPendingCount } =
    useRealtimeNetworkSync(token, (summary) => {
      void loadActiveSessions({ silent: true });
      if (summary.syncedCount > 0) {
        setAlertConfig({
          visible: true,
          title: "Đồng bộ thành công",
          message: `Đã gửi ${summary.syncedCount} bản ghi điểm danh lên máy chủ.`,
          type: "success",
          confirmText: "Đóng",
        });
      }
    });

  useEffect(() => {
    let mounted = true;
    void getHardwareDeviceIdentifier().then((info) => {
      if (mounted) setDeviceInfo(info);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadActiveSessions();
    }, [loadActiveSessions])
  );

  // Auto-poll for newly opened sessions every 8s while screen is open and online
  useEffect(() => {
    if (!token || !isOnline) return;
    const timer = setInterval(() => {
      void loadActiveSessions({ silent: true });
    }, 8000);
    return () => clearInterval(timer);
  }, [isOnline, loadActiveSessions, token]);

  const activeSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;
  const hasAttended = Boolean(activeSession?.alreadyCheckedIn);
  const currentGps = liveCoords ?? cachedGps;

  const handleOpenVerificationSheet = async () => {
    if (!activeSession) return;
    track("guest_checkin_attempted", { mode: "live" });
    setIsSheetOpen(true);

    // Proactively capture fresh GPS coordinates as soon as the sheet opens
    const freshLoc = await getCurrentLocation();
    if (freshLoc) {
      setLiveCoords(freshLoc);
    }
  };

  const cancelCheckin = () => {
    if (isVerifying) return;
    track("guest_checkin_dropped", { mode: "live", result: "cancelled" });
    setIsSheetOpen(false);
  };

  const handleConfirmAttendance = async () => {
    if (!activeSession || !token) return;

    setIsVerifying(true);
    let capturedLoc: LocationCoordinates | null = null;
    try {
      const device = deviceInfo ?? (await getHardwareDeviceIdentifier());
      setDeviceInfo(device);

      const loc = await getCurrentLocation();
      if (!loc) {
        setLiveCoords(null);
        setIsVerifying(false);
        setIsSheetOpen(false);
        setAlertConfig({
          visible: true,
          title: "Thiếu quyền định vị",
          message:
            gpsError ||
            "Ứng dụng cần quyền vị trí để xác thực phạm vi phòng học.",
          type: "warning",
          confirmText: "Mở Cài đặt",
          cancelText: "Đóng",
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            void Linking.openSettings();
          },
        });
        return;
      }

      capturedLoc = loc;
      setLiveCoords(loc);

      const nowIso = new Date().toISOString();
      const nowDisplay = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      if (!isOnline) {
        await enqueueRealtimeOfflineCheckIn({
          sessionId: activeSession.id,
          courseTitle: activeSession.title,
          roomName: activeSession.roomName,
          deviceUuid: device.deviceUuid,
          latitude: loc.latitude,
          longitude: loc.longitude,
          isMocked: loc.isMocked,
          accuracy: loc.accuracy ?? undefined,
          clientTimestamp: nowIso,
          displayTime: nowDisplay,
        });

        const nextPending = await refreshPendingCount();
        track("guest_checkin_queued", { mode: "live" });
        setIsSheetOpen(false);

        setFeedback({
          visible: true,
          status: "OFFLINE_QUEUED",
          title: activeSession.title,
          roomName: activeSession.roomName,
          timestamp: nowDisplay,
          pendingCount: nextPending,
        });
        return;
      }

      const result = await attendanceApi.checkIn(token, {
        sessionId: activeSession.id,
        deviceUuid: device.deviceUuid,
        latitude: loc.latitude,
        longitude: loc.longitude,
        isMocked: loc.isMocked,
        accuracy: loc.accuracy ?? undefined,
        isOfflineSync: false,
        clientTimestamp: nowIso,
      });

      track("guest_checkin_completed", { mode: "live" });
      setIsSheetOpen(false);

      // Mark session checked in locally and refresh from DB
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                alreadyCheckedIn: true,
                myAttendanceStatus: result.record.status,
                myCheckedInAt: result.record.checkedInAt,
              }
            : s
        )
      );

      setFeedback({
        visible: true,
        status: "SUCCESS",
        title: result.session.title,
        roomName: result.session.roomName,
        distanceMeters: result.geofence.distanceMeters,
        radiusMeters: result.geofence.radiusMeters,
        timestamp: new Date(result.record.checkedInAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        isFlagged: result.geofence.status === "FLAGGED",
        message: result.geofence.reason,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          // Automatic fallback to persistent Offline Queue on network drop
          const device = deviceInfo ?? (await getHardwareDeviceIdentifier());
          const fallbackLoc = capturedLoc;
          const nowIso = new Date().toISOString();
          const nowDisplay = new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });

          if (fallbackLoc) {
            await enqueueRealtimeOfflineCheckIn({
              sessionId: activeSession.id,
              courseTitle: activeSession.title,
              roomName: activeSession.roomName,
              deviceUuid: device.deviceUuid,
              latitude: fallbackLoc.latitude,
              longitude: fallbackLoc.longitude,
              isMocked: fallbackLoc.isMocked,
              accuracy: fallbackLoc.accuracy ?? undefined,
              clientTimestamp: nowIso,
              displayTime: nowDisplay,
            });
            const nextPending = await refreshPendingCount();
            track("guest_checkin_queued", { mode: "live" });
            setIsSheetOpen(false);
            setFeedback({
              visible: true,
              status: "OFFLINE_QUEUED",
              title: activeSession.title,
              roomName: activeSession.roomName,
              timestamp: nowDisplay,
              pendingCount: nextPending,
              message:
                "Mất kết nối tới máy chủ. Bản ghi điểm danh đã được lưu vào Hàng đợi Ngoại tuyến và sẽ tự đồng bộ khi có mạng.",
            });
            return;
          }
        }

        track("guest_checkin_dropped", { mode: "live", result: "failed" });
        setIsSheetOpen(false);

        if (err.code === "OUTSIDE_GEOFENCE" || err.code === "MOCK_LOCATION_DETECTED") {
          setFeedback({
            visible: true,
            status: "OUT_OF_BOUNDS",
            title: activeSession.title,
            roomName: activeSession.roomName,
            distanceMeters:
              typeof err.details?.distanceMeters === "number" ? err.details.distanceMeters : 0,
            radiusMeters:
              typeof err.details?.radiusMeters === "number"
                ? err.details.radiusMeters
                : activeSession.radiusMeters,
            message: err.message,
          });
          return;
        }

        if (
          err.code === "DEVICE_NOT_RECOGNIZED" ||
          err.code === "DEVICE_BINDING_CONFLICT" ||
          err.code === "DEVICE_INTEGRITY_COMPROMISED"
        ) {
          setFeedback({
            visible: true,
            status: "DEVICE_MISMATCH",
            title: activeSession.title,
            roomName: activeSession.roomName,
            deviceUuid: deviceInfo?.deviceUuid,
            message: err.message,
          });
          return;
        }

        if (err.code === "ALREADY_CHECKED_IN") {
          void loadActiveSessions({ silent: true });
          setFeedback({
            visible: true,
            status: "SUCCESS",
            title: activeSession.title,
            roomName: activeSession.roomName,
            message: "Bạn đã hoàn tất điểm danh cho ca học này trước đó.",
          });
          return;
        }

        setAlertConfig({
          visible: true,
          title: "Điểm danh chưa thành công",
          message: err.message,
          type: "warning",
          confirmText: "Đóng",
        });
        return;
      }

      track("guest_checkin_dropped", { mode: "live", result: "failed" });
      setIsSheetOpen(false);
      setAlertConfig({
        visible: true,
        title: "Lỗi điểm danh",
        message: "Không thể hoàn tất xác thực điểm danh. Vui lòng thử lại.",
        type: "danger",
        confirmText: "Đóng",
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSendHeartbeat = async () => {
    if (!token || !activeSession) return;
    setIsSendingHeartbeat(true);
    try {
      await sessionsApi.sendHeartbeat(token, activeSession.id, {
        batteryLevel: 15,
        networkState: isOnline ? "POOR" : "OFFLINE",
        note: "Thiết bị sinh viên báo pin yếu / tín hiệu mạng kém trong giờ điểm danh",
      });
      setAlertConfig({
        visible: true,
        title: "Đã gửi cảnh báo",
        message: `Đã thông báo tình trạng thiết bị tới giảng viên ca "${activeSession.title}".`,
        type: "info",
        confirmText: "Đóng",
      });
    } catch (err) {
      setAlertConfig({
        visible: true,
        title: "Không gửi được cảnh báo",
        message: err instanceof Error ? err.message : "Vui lòng thử lại sau.",
        type: "warning",
        confirmText: "Đóng",
      });
    } finally {
      setIsSendingHeartbeat(false);
    }
  };

  const handleRetryFromFeedback = () => {
    setFeedback((prev) => ({ ...prev, visible: false }));
    void handleOpenVerificationSheet();
  };

  const handleConfirmLogout = async () => {
    setIsLogoutConfirmOpen(false);
    await clearSession();
    router.replace("/(auth)/login");
  };

  return (
    <SafeAreaView style={styles.guestHome__container_01} edges={["top"]} data-component="GuestAttendanceScreen">
      {/* Fixed Top Bar */}
      <View style={styles.topHeaderBar}>
        <View style={styles.guestHome__logoRow_01}>
          <View style={styles.guestHome__logoIconCircle_01}>
            <Ionicons name="stopwatch-outline" size={18} color="#FFFFFF" />
            <View style={styles.guestHome__logoAccentDot_01} />
          </View>
          <Text style={styles.guestHome__logoText_01}>
            quickattend<Text style={styles.guestHome__logoDot_01}>.</Text>
          </Text>
        </View>

        <TouchableOpacity
          style={styles.logoutChip}
          onPress={() => {
            if (token) {
              setIsLogoutConfirmOpen(true);
            } else {
              router.push("/(auth)/login");
            }
          }}
        >
          <Ionicons
            name={token ? "log-out-outline" : "log-in-outline"}
            size={15}
            color={COLORS.textDark}
            style={{ marginRight: 5 }}
          />
          <Text style={styles.logoutChipText}>{token ? "Đăng xuất" : "Đăng nhập"}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadActiveSessions({ refreshing: true })}
            tintColor={COLORS.primaryGreenDark}
          />
        }
      >
        <View style={styles.centerBlock}>
          {/* Greeting */}
          <View style={styles.guestHome__greetingGroup_01}>
            <Text style={styles.guestHome__dateText_01}>{formatVietnameseDateUpper()}</Text>
            <Text style={styles.guestHome__greetingName_01}>
              Xin chào, {user?.fullName || "Sinh viên"}
            </Text>
            {user?.email ? (
              <Text style={styles.guestEmailSubtext} numberOfLines={1}>
                {user.email}
              </Text>
            ) : null}
          </View>

          <OfflineBanner
            isOnline={isOnline}
            pendingCount={pendingCount}
            isSyncing={isSyncing}
            onSyncPress={() => void syncNow()}
          />

          {/* Session Code Filter Search Bar */}
          {token ? (
            <View style={styles.codeSearchRow}>
              <View style={styles.codeSearchInputWrap}>
                <Ionicons name="key-outline" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.codeSearchInput, webInputReset]}
                  placeholder="Nhập mã phiên 6 số"
                placeholderTextColor={COLORS.textSubtle}
                value={sessionCodeFilter}
                onChangeText={setSessionCodeFilter}
                keyboardType="number-pad"
                maxLength={6}
                returnKeyType="search"
                onSubmitEditing={() => void loadActiveSessions({ refreshing: true, code: sessionCodeFilter })}
              />
              {sessionCodeFilter.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setSessionCodeFilter("");
                    void loadActiveSessions({ refreshing: true, code: "" });
                  }}
                >
                  <Ionicons name="close-circle" size={18} color={COLORS.textSubtle} />
                </TouchableOpacity>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.codeSearchBtn}
              onPress={() => void loadActiveSessions({ refreshing: true, code: sessionCodeFilter })}
              accessibilityLabel="Tìm theo mã phiên"
            >
              <Ionicons name="search" size={17} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.qrScanBtn}
              onPress={() => router.push("/(guest)/scan")}
              accessibilityLabel="Quét mã QR"
            >
              <MaterialCommunityIcons name="qrcode-scan" size={18} color={COLORS.cardDark} />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Main Content States */}
        {!token ? (
          <ErrorStateView
            title="Đăng nhập để điểm danh"
            message="Vui lòng đăng nhập tài khoản sinh viên để tham gia phiên điểm danh."
            retryLabel="Đăng nhập"
            onRetry={() => router.replace("/(auth)/login")}
          />
        ) : isLoadingSessions ? (
          <LoadingStateView message="Đang tìm phiên điểm danh..." skeletonCount={1} />
        ) : loadError && sessions.length === 0 ? (
          <ErrorStateView
            title="Không tải được phiên học"
            message={loadError}
            onRetry={() => void loadActiveSessions()}
          />
        ) : !activeSession ? (
          <EmptyStateView
            icon="radio-outline"
            title="Chưa có phiên điểm danh"
            description="Khi giảng viên mở phiên, ca học sẽ tự động xuất hiện tại đây."
            actionLabel="Tải lại"
            onAction={() => void loadActiveSessions({ refreshing: true })}
          />
        ) : (
          <View style={styles.guestHome__centerArea_01}>
            {/* Switcher if multiple sessions are active simultaneously */}
            {sessions.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sessionTabsRow}
              >
                {sessions.map((item) => {
                  const selected = item.id === activeSession.id;
                  return (
                    <TouchableOpacity
                      key={`sess-tab-${item.id}`}
                      style={[styles.sessionTabPill, selected && styles.sessionTabPillActive]}
                      onPress={() => setSelectedSessionId(item.id)}
                    >
                      <Text
                        style={[
                          styles.sessionTabText,
                          selected && styles.sessionTabTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {formatRoomLabel(item.roomName)} • {formatSessionCode(item.sessionCode)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Hero Dark Card */}
            <View style={styles.guestHome__darkCard_01}>
              <View style={styles.darkCardHeaderRow}>
                <Text style={styles.guestHome__darkCardTag_01}>
                  MÃ {formatSessionCode(activeSession.sessionCode)}
                </Text>
                <View style={styles.radiusBadgeDark}>
                  <Text style={styles.radiusBadgeDarkText}>Bán kính {activeSession.radiusMeters}m</Text>
                </View>
              </View>

              <Text style={styles.guestHome__darkCardHeading_01}>
                {activeSession.title}
              </Text>

              <View style={styles.guestHome__courseDetailsGroup_01}>
                <Text style={styles.guestHome__courseDetailsText_01}>
                  Phòng {formatRoomLabel(activeSession.roomName)} • {activeSession.hostName}
                </Text>
                <Text style={styles.guestHome__courseTimeText_01}>
                  {formatSessionWindow(activeSession.startedAt, activeSession.endsAt)}
                </Text>
              </View>

              {/* Primary 1-Tap CTA Button */}
              <TouchableOpacity
                style={[
                  styles.guestHome__ctaButton_01,
                  hasAttended && styles.guestHome__ctaButtonDisabled_01,
                ]}
                onPress={() => void handleOpenVerificationSheet()}
                disabled={hasAttended}
                activeOpacity={0.88}
              >
                <Text style={styles.guestHome__ctaButtonText_01}>
                  {hasAttended ? "Đã điểm danh" : "Điểm danh"}
                </Text>
                {!hasAttended ? (
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={COLORS.cardDark}
                    style={{ marginLeft: 8 }}
                  />
                ) : (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={COLORS.primaryGreenDark}
                    style={{ marginLeft: 8 }}
                  />
                )}
              </TouchableOpacity>
            </View>

            {/* Emergency Low Battery / Poor Network Button */}
            {!hasAttended ? (
              <TouchableOpacity
                style={styles.heartbeatButton}
                onPress={() => void handleSendHeartbeat()}
                disabled={isSendingHeartbeat}
                activeOpacity={0.8}
              >
                {isSendingHeartbeat ? (
                  <ActivityIndicator size="small" color="#C2410C" />
                ) : (
                  <>
                    <Ionicons name="pulse-outline" size={16} color="#C2410C" style={{ marginRight: 6 }} />
                    <Text style={styles.heartbeatButtonText}>
                      Báo pin yếu / mạng yếu
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        )}
        </View>
      </ScrollView>

      {/* Verification Bottom Sheet */}
      <Modal visible={isSheetOpen} transparent animationType="slide" onRequestClose={cancelCheckin}>
        <View style={styles.guestHome__modalOverlay_01}>
          <View style={styles.guestHome__sheetCard_01}>
            <View style={styles.guestHome__sheetNotch_01} />
            <View style={styles.sheetHeader}>
              <Text style={styles.guestHome__sheetTitle_01}>Xác thực điểm danh</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                hitSlop={12}
                onPress={cancelCheckin}
                disabled={isVerifying}
              >
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            {activeSession ? (
              <>
                <View style={styles.guestHome__sheetCourseBox_01}>
                  <View style={styles.guestHome__sheetCourseRow_01}>
                    <Text style={styles.guestHome__sheetCourseName_01}>
                      {activeSession.title}
                    </Text>
                    <Text style={styles.guestHome__sheetShiftTag_01}>
                      {formatSessionCode(activeSession.sessionCode)}
                    </Text>
                  </View>

                  <View style={styles.guestHome__sheetLecturerRow_01}>
                    <Ionicons
                      name="person-outline"
                      size={14}
                      color={COLORS.textMuted}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.guestHome__sheetLecturerText_01}>
                      {activeSession.hostName}
                    </Text>
                  </View>

                  <View style={styles.guestHome__sheetMetaRow_01}>
                    <View style={styles.guestHome__sheetMetaItem_01}>
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color={COLORS.textMuted}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={styles.guestHome__sheetMetaText_01}>
                        {formatSessionWindow(activeSession.startedAt, activeSession.endsAt)}
                      </Text>
                    </View>

                    <Text style={styles.guestHome__sheetDotSeparator_01}>•</Text>

                    <View style={styles.guestHome__sheetMetaItem_01}>
                      <MaterialCommunityIcons
                        name="door-sliding"
                        size={14}
                        color={COLORS.textMuted}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={styles.guestHome__sheetMetaText_01}>
                        Phòng {formatRoomLabel(activeSession.roomName)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.guestHome__sheetCriteriaList_01}>
                  {/* Item 1: Location */}
                  <View style={styles.guestHome__sheetCriteriaItem_01}>
                    <View style={styles.guestHome__sheetCriteriaIconCircle_01}>
                      <MaterialCommunityIcons
                        name="crosshairs-gps"
                        size={18}
                        color={COLORS.primaryGreenDark}
                      />
                    </View>
                    <View style={styles.guestHome__sheetCriteriaTextGroup_01}>
                      <Text style={styles.guestHome__sheetCriteriaTitle_01}>
                        Vị trí lớp học
                      </Text>
                      <Text style={styles.guestHome__sheetCriteriaSubtitle_01}>
                        {gpsLoading
                          ? "Đang xác định vị trí..."
                          : currentGps
                          ? `Bán kính ${activeSession.radiusMeters}m • Đã sẵn sàng`
                          : gpsError || "Chưa có tín hiệu định vị"}
                      </Text>
                    </View>
                  </View>

                  {/* Item 2: Device */}
                  <View style={styles.guestHome__sheetCriteriaItem_01}>
                    <View style={styles.guestHome__sheetCriteriaIconCircle_01}>
                      <MaterialCommunityIcons
                        name="cellphone-check"
                        size={18}
                        color={COLORS.primaryGreenDark}
                      />
                    </View>
                    <View style={styles.guestHome__sheetCriteriaTextGroup_01}>
                      <Text style={styles.guestHome__sheetCriteriaTitle_01}>
                        Thiết bị đăng ký
                      </Text>
                      <Text style={styles.guestHome__sheetCriteriaSubtitle_01}>
                        {deviceInfo?.deviceName || "Thiết bị di động"}
                      </Text>
                    </View>
                  </View>

                  {/* Item 3: Network Mode */}
                  <View style={styles.guestHome__sheetCriteriaItem_01}>
                    <View style={styles.guestHome__sheetCriteriaIconCircle_01}>
                      <Ionicons
                        name={isOnline ? "cloud-done-outline" : "cloud-offline-outline"}
                        size={18}
                        color={isOnline ? COLORS.primaryGreenDark : "#B45309"}
                      />
                    </View>
                    <View style={styles.guestHome__sheetCriteriaTextGroup_01}>
                      <Text style={styles.guestHome__sheetCriteriaTitle_01}>
                        Kết nối mạng
                      </Text>
                      <Text style={styles.guestHome__sheetCriteriaSubtitle_01}>
                        {isOnline
                          ? "Trực tuyến • Ghi nhận ngay"
                          : "Ngoại tuyến • Lưu tạm chờ đồng bộ"}
                      </Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.guestHome__sheetConfirmButton_01,
                    isVerifying && { opacity: 0.7 },
                  ]}
                  onPress={() => void handleConfirmAttendance()}
                  disabled={isVerifying}
                  activeOpacity={0.88}
                >
                  {isVerifying ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons
                        name="finger-print-outline"
                        size={18}
                        color={COLORS.primaryGreen}
                        style={{ marginRight: 8 }}
                      />
                      <Text style={styles.guestHome__sheetConfirmButtonText_01}>
                        Xác nhận điểm danh
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* 4-State Branded Feedback Bottom Sheet */}
      <FeedbackBottomSheet
        visible={feedback.visible}
        onClose={() => setFeedback((prev) => ({ ...prev, visible: false }))}
        status={feedback.status}
        title={feedback.title}
        roomName={formatRoomLabel(feedback.roomName)}
        distanceMeters={feedback.distanceMeters}
        radiusMeters={feedback.radiusMeters}
        timestamp={feedback.timestamp}
        deviceUuid={feedback.deviceUuid}
        pendingCount={feedback.pendingCount}
        isFlagged={feedback.isFlagged}
        message={feedback.message}
        onRetry={feedback.status === "OUT_OF_BOUNDS" ? handleRetryFromFeedback : undefined}
      />

      {/* General Alert Modal */}
      <CustomAlertModal
        visible={alertConfig.visible}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.confirmText || "Đóng"}
        cancelText={alertConfig.cancelText}
        onConfirm={alertConfig.onConfirm}
      />

      {/* Logout Confirmation */}
      <CustomAlertModal
        visible={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={() => void handleConfirmLogout()}
        title="Đăng xuất"
        message="Bạn có muốn đăng xuất khỏi tài khoản hiện tại?"
        type="warning"
        confirmText="Đăng xuất"
        cancelText="Hủy"
      />
    </SafeAreaView>
  );
}

const webInputReset: TextStyle | undefined =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as unknown as TextStyle) : undefined;

const styles = StyleSheet.create({
  guestHome__container_01: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 56,
  },
  centerBlock: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    gap: 16,
  },
  guestHome__topSection_01: {
    gap: 10,
  },
  topHeaderBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 10,
  },
  guestHome__logoRow_01: {
    flexDirection: "row",
    alignItems: "center",
  },
  guestHome__logoIconCircle_01: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.cardDark,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    position: "relative",
  },
  guestHome__logoAccentDot_01: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.primaryGreen,
  },
  guestHome__logoText_01: {
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    color: COLORS.textDark,
    letterSpacing: -0.5,
  },
  guestHome__logoDot_01: {
    color: COLORS.primaryGreen,
  },
  logoutChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  logoutChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: COLORS.textDark,
  },
  guestHome__greetingGroup_01: {
    gap: 3,
    marginTop: 4,
  },
  guestHome__dateText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  guestHome__greetingName_01: {
    fontFamily: FONTS.bold,
    fontSize: 25,
    color: COLORS.textDark,
  },
  guestEmailSubtext: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  studentChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  guestHome__studentIdChip_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: "100%",
  },
  guestHome__studentIdText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: "#334155",
    flexShrink: 1,
  },
  deviceChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  deviceChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.primaryGreenDark,
  },
  codeSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  codeSearchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    height: 44,
  },
  codeSearchInput: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textDark,
  },
  codeSearchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.cardDark,
    alignItems: "center",
    justifyContent: "center",
  },
  qrScanBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  guestHome__centerArea_01: {
    gap: 14,
  },
  sessionTabsRow: {
    gap: 8,
  },
  sessionTabPill: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  sessionTabPillActive: {
    backgroundColor: COLORS.cardDark,
  },
  sessionTabText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: "#475569",
  },
  sessionTabTextActive: {
    color: "#FFFFFF",
  },
  guestHome__darkCard_01: {
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.xxl,
    padding: 22,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 4,
  },
  darkCardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  guestHome__darkCardTag_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.primaryGreen,
    letterSpacing: 0.7,
    flex: 1,
  },
  radiusBadgeDark: {
    backgroundColor: "rgba(16, 185, 129, 0.18)",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  radiusBadgeDarkText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.primaryGreen,
  },
  guestHome__darkCardHeading_01: {
    fontFamily: FONTS.bold,
    fontSize: 21,
    lineHeight: 28,
    color: "#FFFFFF",
    marginTop: 8,
  },
  guestHome__courseDetailsGroup_01: {
    marginTop: 10,
    gap: 4,
  },
  guestHome__courseDetailsText_01: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: "#CBD5E1",
  },
  guestHome__courseTimeText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textSubtle,
  },
  guestHome__ctaButton_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.full,
    paddingVertical: 16,
    marginTop: 22,
  },
  guestHome__ctaButtonDisabled_01: {
    opacity: 0.85,
    backgroundColor: "#DCFCE7",
  },
  guestHome__ctaButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.cardDark,
    letterSpacing: 0.5,
  },
  guestHome__gpsStatusChip_01: {
    alignSelf: "center",
    borderRadius: RADIUS.full,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  guestHome__statusChipNormal_01: {
    backgroundColor: "#ECFDF5",
  },
  guestHome__statusChipOffline_01: {
    backgroundColor: "#FEF3C7",
  },
  guestHome__statusChipSuccess_01: {
    backgroundColor: "#DCFCE7",
  },
  guestHome__gpsStatusText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    textAlign: "center",
  },
  guestHome__statusTextNormal_01: {
    color: COLORS.primaryGreenDark,
  },
  guestHome__statusTextOffline_01: {
    color: "#B45309",
  },
  guestHome__statusTextSuccess_01: {
    color: "#15803D",
  },
  heartbeatButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    borderRadius: RADIUS.full,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  heartbeatButtonText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: "#C2410C",
  },
  guestHome__securityFooter_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 8,
  },
  guestHome__securityFooterText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: "center",
    flexShrink: 1,
  },
  guestHome__modalOverlay_01: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.48)",
    justifyContent: "flex-end",
  },
  guestHome__sheetCard_01: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 32,
  },
  guestHome__sheetNotch_01: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  guestHome__sheetTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    color: COLORS.textDark,
  },
  guestHome__sheetCourseBox_01: {
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    marginBottom: 16,
  },
  guestHome__sheetCourseRow_01: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  guestHome__sheetCourseName_01: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.textDark,
    flex: 1,
    flexShrink: 1,
  },
  guestHome__sheetShiftTag_01: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.primaryGreenDark,
  },
  guestHome__sheetLecturerRow_01: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  guestHome__sheetLecturerText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  guestHome__sheetMetaRow_01: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  guestHome__sheetMetaItem_01: {
    flexDirection: "row",
    alignItems: "center",
  },
  guestHome__sheetMetaText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  guestHome__sheetDotSeparator_01: {
    marginHorizontal: 8,
    color: COLORS.textSubtle,
  },
  guestHome__sheetCriteriaHeading_01: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  guestHome__sheetCriteriaList_01: {
    gap: 12,
    marginBottom: 20,
  },
  guestHome__sheetCriteriaItem_01: {
    flexDirection: "row",
    alignItems: "center",
  },
  guestHome__sheetCriteriaIconCircle_01: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: "#E6F4EA",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  guestHome__sheetCriteriaTextGroup_01: {
    flex: 1,
    marginRight: 8,
  },
  guestHome__sheetCriteriaTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
  },
  guestHome__sheetCriteriaSubtitle_01: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  guestHome__sheetCriteriaBadge_01: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  guestHome__sheetCriteriaBadgeText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: "#15803D",
  },
  guestHome__sheetConfirmButton_01: {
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
  guestHome__sheetConfirmButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#FFFFFF",
    letterSpacing: 0.6,
  },
});
