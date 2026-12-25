import React, { useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTemplateStore, type TemplateItem } from "../../src/stores/templateStore";
import { useSessionStore } from "../../src/stores/sessionStore";
import { DelegationModal } from "../../src/components/DelegationModal";
import { CustomAlertModal } from "../../src/components/CustomAlertModal";
import {
  OfflineBanner,
  LoadingStateView,
  EmptyStateView,
  ErrorStateView,
} from "../../src/components/AppStateViews";
import { EDU_EMAIL_REGEX } from "@quickattend/contracts";
import { useRealtimeNetworkSync } from "../../src/hooks/useRealtimeNetworkSync";
import {
  ApiClientError,
  delegationsApi,
  sessionsApi,
  templatesApi,
  type DelegationDTO,
  type RemoteTemplateDTO,
  type SessionDTO,
} from "../../src/services/realtimeApi";
import { flushPendingCloseSession } from "../../src/services/pendingSessionClose";
import { track } from "../../src/services/monitoring";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

function formatVietnameseToday(): string {
  const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const now = new Date();
  const dayName = days[now.getDay()];
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `Hôm nay, ${dayName} ${dd}/${mm}`;
}

export default function HostDashboardScreen() {
  const router = useRouter();
  const token = useSessionStore((state) => state.token);
  const user = useSessionStore((state) => state.user);
  const setActiveSession = useSessionStore((state) => state.setActiveSession);
  const clearSession = useSessionStore((state) => state.clearSession);

  const localTemplates = useTemplateStore((state) => state.templates);
  const localReceivedTemplates = useTemplateStore((state) => state.receivedTemplates);
  const delegateTemplate = useTemplateStore((state) => state.delegateTemplate);
  const revokeDelegation = useTemplateStore((state) => state.revokeDelegation);

  const { isOnline } = useRealtimeNetworkSync(null);

  const [remoteTemplates, setRemoteTemplates] = useState<RemoteTemplateDTO[]>([]);
  const [receivedDelegations, setReceivedDelegations] = useState<DelegationDTO[]>([]);
  const [sentDelegations, setSentDelegations] = useState<DelegationDTO[]>([]);
  const [activeSession, setLiveActiveSession] = useState<SessionDTO | null>(null);

  const [isLoading, setIsLoading] = useState(Boolean(token));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startingTemplateId, setStartingTemplateId] = useState<number | null>(null);
  const isStartingRef = useRef(false);

  const [isDelegationOpen, setIsDelegationOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<{ id: number; title: string } | null>(
    null
  );
  const [conflictSession, setConflictSession] = useState<{
    sessionId: number;
    title: string;
    sessionCode: string;
  } | null>(null);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const loadHostData = useCallback(
    async (refreshing = false) => {
      if (!token) {
        setIsLoading(false);
        setIsRefreshing(false);
        setLoadError(null);
        return;
      }

      if (refreshing) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        await flushPendingCloseSession(token);
        const [tpls, activeRes, received, sent] = await Promise.all([
          templatesApi.list(token),
          sessionsApi.getActiveForHost(token),
          delegationsApi.listReceived(token).catch(() => [] as DelegationDTO[]),
          delegationsApi.listSent(token).catch(() => [] as DelegationDTO[]),
        ]);

        setRemoteTemplates(tpls);
        setLiveActiveSession(activeRes.activeSession);
        setActiveSession(activeRes.activeSession?.id ?? null, activeRes.activeSession?.endsAt ?? null);
        setReceivedDelegations(received);
        setSentDelegations(sent);
        setLoadError(null);
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          await clearSession();
          router.replace("/(auth)/login");
          return;
        }
        setLoadError(
          err instanceof Error
            ? err.message
            : "Không thể tải danh sách mẫu ca học từ máy chủ."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [clearSession, router, setActiveSession, token]
  );

  useFocusEffect(
    useCallback(() => {
      void loadHostData(false);
    }, [loadHostData])
  );

  const handleOpenActiveSession = (session: SessionDTO) => {
    setActiveSession(session.id, session.endsAt);
    router.push({
      pathname: "/(host)/session",
      params: {
        sessionId: String(session.id),
        sessionCode: session.sessionCode,
        title: session.title,
        roomName: session.roomName,
        duration: String(session.durationMinutes),
        endsAt: session.endsAt,
      },
    });
  };

  const handleStartLiveSession = async (templateId: number, fallbackTitle: string) => {
    if (!token || isStartingRef.current) return;
    isStartingRef.current = true;
    setStartingTemplateId(templateId);
    try {
      const started = await sessionsApi.start(token, { templateId });
      setLiveActiveSession(started);
      setActiveSession(started.id, started.endsAt);
      track("host_session_started", { mode: "live" });
      router.push({
        pathname: "/(host)/session",
        params: {
          sessionId: String(started.id),
          sessionCode: started.sessionCode,
          title: started.title,
          roomName: started.roomName,
          duration: String(started.durationMinutes),
          endsAt: started.endsAt,
        },
      });
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.code === "ACTIVE_SESSION_CONFLICT" &&
        typeof err.details?.activeSessionId === "number"
      ) {
        setConflictSession({
          sessionId: err.details.activeSessionId,
          title: (err.details.title as string) || fallbackTitle,
          sessionCode: (err.details.sessionCode as string) || "",
        });
      } else {
        Alert.alert(
          "Không thể mở phiên",
          err instanceof Error ? err.message : "Vui lòng kiểm tra kết nối mạng và thử lại."
        );
      }
    } finally {
      isStartingRef.current = false;
      setStartingTemplateId(null);
    }
  };

  const handleStartDemoSession = (template: TemplateItem) => {
    router.push({
      pathname: "/(host)/session",
      params: {
        title: template.title,
        roomName: template.roomName,
        duration: template.durationMinutes.toString(),
      },
    });
    track("host_session_started", { mode: "demo" });
  };

  const handleOpenDelegation = (item: { id: number; title: string }) => {
    setSelectedTemplate(item);
    setIsDelegationOpen(true);
  };

  const handleDelegateConfirm = async (email: string, hours: number) => {
    if (!selectedTemplate) return;
    const cleanEmail = email.trim().toLowerCase();

    try {
      if (token) {
        const created = await delegationsApi.create(token, {
          templateId: selectedTemplate.id,
          receiverEmail: cleanEmail,
          durationHours: hours,
        });
        track("delegation_created", { mode: "live" });
        await loadHostData(true);
        Alert.alert(
          "Ủy quyền thành công",
          `Đã bàn giao quyền quản lý ca học "${selectedTemplate.title}" cho giảng viên ${created.receiverEmail} trong ${hours} giờ.`
        );
      } else {
        if (!EDU_EMAIL_REGEX.test(cleanEmail)) {
          throw new Error("Email giảng viên phải thuộc tên miền trường đại học (.edu hoặc .edu.vn)");
        }
        delegateTemplate(selectedTemplate.id, cleanEmail, hours);
        Alert.alert(
          "Ủy quyền mô phỏng",
          `Đã mô phỏng bàn giao ca học "${selectedTemplate.title}" cho ${cleanEmail} trong ${hours} giờ (chế độ xem trước).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Có lỗi khi kết nối ủy quyền";
      Alert.alert("Ủy quyền thất bại", msg);
    }
  };

  const handleRevokeRemoteDelegation = async (delegationId: number) => {
    if (!token) return;
    try {
      await delegationsApi.revoke(token, delegationId);
      await loadHostData(true);
      Alert.alert("Thu hồi thành công", "Đã thu hồi quyền quản lý ca học.");
    } catch (err) {
      Alert.alert(
        "Thu hồi thất bại",
        err instanceof Error ? err.message : "Không thể thu hồi ủy quyền lúc này."
      );
    }
  };

  const handleConfirmLogout = async () => {
    setIsLogoutConfirmOpen(false);
    await clearSession();
    router.replace("/(auth)/login");
  };

  const activeDelegationByTemplate = new Map<number, DelegationDTO>();
  for (const d of sentDelegations) {
    if (d.templateId && d.status === "ACCEPTED") {
      activeDelegationByTemplate.set(d.templateId, d);
    }
  }

  return (
    <View style={styles.hostManage__container_01} data-component="HostDashboardScreen">
      <ScrollView
        contentContainerStyle={styles.hostManage__scrollContent_01}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadHostData(true)}
            tintColor={COLORS.primaryGreenDark}
          />
        }
      >
        {/* Header Section: Title & Lecturer Actions */}
        <View style={styles.hostManage__header_01}>
          <View style={styles.hostManage__titleGroup_01}>
            <Text style={styles.hostManage__title_01}>Quản lý điểm danh</Text>
            <View style={styles.hostManage__dateBadge_01}>
              <Text style={styles.hostManage__dateBadgeText_01}>{formatVietnameseToday()}</Text>
            </View>
            {user ? (
              <Text style={styles.hostProfileSubtext} numberOfLines={1}>
                {user.fullName} • {user.email}
              </Text>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.hostManage__avatarWrapper_01}
            onPress={() => {
              if (token) {
                setIsLogoutConfirmOpen(true);
              } else {
                router.push("/(auth)/login");
              }
            }}
            accessibilityLabel={token ? "Đăng xuất tài khoản" : "Đăng nhập tài khoản"}
          >
            <View style={styles.hostManage__avatarCircle_01}>
              <Ionicons
                name={token ? "log-out-outline" : "person"}
                size={20}
                color="#FFFFFF"
              />
            </View>
            <View style={styles.hostManage__onlineDot_01} />
          </TouchableOpacity>
        </View>

        <OfflineBanner isOnline={isOnline} />

        {/* Unauthenticated Sign-in Prompt Banner */}
        {!token ? (
          <View style={styles.authNoticeCard}>
            <View style={styles.authNoticeTextGroup}>
              <Text style={styles.authNoticeTitle}>Chế độ xem trước (Chưa đăng nhập)</Text>
              <Text style={styles.authNoticeDesc}>
                Đăng nhập tài khoản Giảng viên (.edu/.edu.vn) để đồng bộ mẫu ca học và mở phiên điểm danh với cơ sở dữ liệu thật.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.authNoticeButton}
              onPress={() => router.push("/(auth)/login")}
            >
              <Text style={styles.authNoticeButtonText}>Đăng nhập</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Active Session Recovery Banner (Fixes Issue #74) */}
        {activeSession ? (
          <TouchableOpacity
            style={styles.activeRecoveryBanner}
            onPress={() => handleOpenActiveSession(activeSession)}
            activeOpacity={0.88}
          >
            <View style={styles.activeRecoveryTop}>
              <View style={styles.liveDotPulse} />
              <Text style={styles.activeRecoveryTag}>PHIÊN ĐANG MỞ • MÃ {activeSession.sessionCode}</Text>
            </View>
            <Text style={styles.activeRecoveryTitle}>{activeSession.title}</Text>
            <View style={styles.activeRecoveryFooter}>
              <Text style={styles.activeRecoveryMeta}>
                {activeSession.roomName} • GPS {activeSession.radiusMeters}m
              </Text>
              <View style={styles.activeRecoveryCta}>
                <Text style={styles.activeRecoveryCtaText}>Theo dõi ngay</Text>
                <Ionicons name="arrow-forward" size={14} color={COLORS.primaryGreen} style={{ marginLeft: 4 }} />
              </View>
            </View>
          </TouchableOpacity>
        ) : null}

        {/* Section: My Class Templates */}
        <View style={styles.hostManage__sectionHeader_01}>
          <Ionicons name="calendar-outline" size={17} color={COLORS.textDark} style={{ marginRight: 6 }} />
          <Text style={styles.hostManage__sectionTitle_01}>Ca học của tôi</Text>
        </View>

        {token ? (
          isLoading ? (
            <LoadingStateView message="Đang tải danh sách mẫu ca học..." skeletonCount={2} />
          ) : loadError ? (
            <ErrorStateView
              title="Không thể tải danh sách ca học"
              message={loadError}
              onRetry={() => void loadHostData(false)}
            />
          ) : remoteTemplates.length === 0 ? (
            <EmptyStateView
              icon="calendar-clear-outline"
              title="Bạn chưa có mẫu ca học nào"
              description="Tạo sẵn mẫu ca học (môn học, phòng học, tọa độ & bán kính GPS) để mở phiên điểm danh chỉ với 1 chạm."
              actionLabel="Tạo mẫu lớp học mới"
              onAction={() => router.push("/(host)/create-template")}
            />
          ) : (
            <View style={styles.hostManage__cardsContainer_01}>
              {remoteTemplates.map((item) => {
                const activeDelegation = activeDelegationByTemplate.get(item.id);
                const isStarting = startingTemplateId === item.id;
                return (
                  <View key={`remote-tpl-${item.id}`} style={styles.hostManage__card_01}>
                    <View style={styles.hostManage__cardHeaderRow_01}>
                      <Text style={styles.hostManage__courseTitle_01} numberOfLines={2}>
                        {item.title}
                      </Text>
                      <View style={styles.hostManage__shiftBadge_01}>
                        <Text style={styles.hostManage__shiftBadgeText_01}>Đã lưu</Text>
                      </View>
                    </View>

                    <View style={styles.hostManage__pillsRow_01}>
                      <View style={styles.hostManage__metaPill_01}>
                        <Ionicons
                          name="location-outline"
                          size={14}
                          color={COLORS.textMuted}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={styles.hostManage__metaPillText_01}>{item.roomName}</Text>
                      </View>

                      <View style={styles.hostManage__metaPill_01}>
                        <MaterialCommunityIcons
                          name="crosshairs-gps"
                          size={14}
                          color={COLORS.textMuted}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={styles.hostManage__metaPillText_01}>
                          GPS ({item.radiusMeters}m)
                        </Text>
                      </View>

                      <View style={styles.hostManage__metaPill_01}>
                        <MaterialCommunityIcons
                          name="timer-outline"
                          size={14}
                          color={COLORS.textMuted}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={styles.hostManage__metaPillText_01}>
                          {item.durationMinutes} phút
                        </Text>
                      </View>
                    </View>

                    <View style={styles.hostManage__beaconRow_01}>
                      <View
                        style={[
                          styles.hostManage__beaconDot_01,
                          { backgroundColor: COLORS.primaryGreen },
                        ]}
                      />
                      <Text style={styles.hostManage__beaconText_01}>
                        Tọa độ GPS: {item.latitude.toFixed(4)}° N, {item.longitude.toFixed(4)}° E
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.hostManage__startButton_01,
                        isStarting && { opacity: 0.7 },
                      ]}
                      onPress={() => void handleStartLiveSession(item.id, item.title)}
                      disabled={isStarting}
                      activeOpacity={0.88}
                    >
                      {isStarting ? (
                        <ActivityIndicator size="small" color={COLORS.primaryGreen} />
                      ) : (
                        <>
                          <Ionicons
                            name="flash"
                            size={16}
                            color={COLORS.primaryGreen}
                            style={{ marginRight: 8 }}
                          />
                          <Text style={styles.hostManage__startButtonText_01}>Bắt đầu ngay</Text>
                        </>
                      )}
                    </TouchableOpacity>

                    {activeDelegation ? (
                      <View style={styles.hostManage__delegatedBanner_01}>
                        <View style={styles.hostManage__delegatedInfo_01}>
                          <Ionicons
                            name="time-outline"
                            size={15}
                            color="#0284C7"
                            style={{ marginRight: 5 }}
                          />
                          <Text style={styles.hostManage__delegatedBannerText_01} numberOfLines={1}>
                            Ủy quyền: {activeDelegation.receiverEmail} ({activeDelegation.durationHours}h)
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => void handleRevokeRemoteDelegation(activeDelegation.id)}
                          style={styles.hostManage__revokeBtn_01}
                        >
                          <Text style={styles.hostManage__revokeBtnText_01}>Thu hồi</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.hostManage__delegateLink_01}
                        onPress={() => handleOpenDelegation({ id: item.id, title: item.title })}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name="swap-horizontal"
                          size={15}
                          color={COLORS.textMuted}
                          style={{ marginRight: 6 }}
                        />
                        <Text style={styles.hostManage__delegateLinkText_01}>
                          Bàn giao quyền cho GV dạy thay
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          )
        ) : (
          <View style={styles.hostManage__cardsContainer_01}>
            {localTemplates.map((item) => (
              <View key={`template-${item.id}`} style={styles.hostManage__card_01}>
                <View style={styles.hostManage__cardHeaderRow_01}>
                  <Text style={styles.hostManage__courseTitle_01} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <View style={styles.hostManage__shiftBadge_01}>
                    <Text style={styles.hostManage__shiftBadgeText_01}>
                      {item.shiftText || "Ca học"}
                    </Text>
                  </View>
                </View>

                <View style={styles.hostManage__pillsRow_01}>
                  <View style={styles.hostManage__metaPill_01}>
                    <Ionicons
                      name="location-outline"
                      size={14}
                      color={COLORS.textMuted}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.hostManage__metaPillText_01}>{item.roomName}</Text>
                  </View>

                  <View style={styles.hostManage__metaPill_01}>
                    <MaterialCommunityIcons
                      name="crosshairs-gps"
                      size={14}
                      color={COLORS.textMuted}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.hostManage__metaPillText_01}>
                      GPS ({item.radiusMeters}m)
                    </Text>
                  </View>

                  <View style={styles.hostManage__metaPill_01}>
                    <MaterialCommunityIcons
                      name="timer-outline"
                      size={14}
                      color={COLORS.textMuted}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.hostManage__metaPillText_01}>
                      {item.durationMinutes} phút
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.hostManage__startButton_01}
                  onPress={() => handleStartDemoSession(item)}
                  activeOpacity={0.88}
                >
                  <Ionicons
                    name="flash"
                    size={16}
                    color={COLORS.primaryGreen}
                    style={{ marginRight: 8 }}
                  />
                  <Text style={styles.hostManage__startButtonText_01}>Bắt đầu ngay</Text>
                </TouchableOpacity>

                {item.isDelegated ? (
                  <View style={styles.hostManage__delegatedBanner_01}>
                    <View style={styles.hostManage__delegatedInfo_01}>
                      <Ionicons name="time-outline" size={15} color="#0284C7" style={{ marginRight: 5 }} />
                      <Text style={styles.hostManage__delegatedBannerText_01} numberOfLines={1}>
                        Ủy quyền: {item.delegatedToEmail} ({item.delegatedHours}h)
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        revokeDelegation(item.id);
                        Alert.alert("Thu hồi thành công", "Đã thu hồi quyền quản lý ca học.");
                      }}
                      style={styles.hostManage__revokeBtn_01}
                    >
                      <Text style={styles.hostManage__revokeBtnText_01}>Thu hồi</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.hostManage__delegateLink_01}
                    onPress={() => handleOpenDelegation({ id: item.id, title: item.title })}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="swap-horizontal"
                      size={15}
                      color={COLORS.textMuted}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.hostManage__delegateLinkText_01}>
                      Bàn giao quyền cho GV dạy thay
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}

        {/* Section: Received Delegations (Live DB when logged in, fallback otherwise) */}
        {token && receivedDelegations.length > 0 ? (
          <View style={styles.hostManage__receivedSection_01}>
            <View style={styles.hostManage__sectionHeader_01}>
              <Ionicons name="git-pull-request-outline" size={17} color="#0284C7" style={{ marginRight: 6 }} />
              <Text style={[styles.hostManage__sectionTitle_01, { color: "#0369A1" }]}>
                Ca học được ủy quyền nhận ({receivedDelegations.length})
              </Text>
            </View>

            {receivedDelegations.map((del) => {
              const title = del.template?.title || del.session?.title || "Ca học được bàn giao";
              const roomName = del.template?.roomName || del.session?.roomName || "Phòng học";
              return (
                <View
                  key={`rx-del-${del.id}`}
                  style={[styles.hostManage__card_01, styles.hostManage__receivedCard_01]}
                >
                  <View style={styles.hostManage__cardHeaderRow_01}>
                    <Text style={styles.hostManage__courseTitle_01} numberOfLines={2}>
                      {title}
                    </Text>
                    <View style={styles.hostManage__receivedBadge_01}>
                      <Text style={styles.hostManage__receivedBadgeText_01}>Được ủy quyền</Text>
                    </View>
                  </View>

                  <View style={styles.hostManage__delegatedFromRow_01}>
                    <Ionicons name="person-outline" size={13} color="#0369A1" style={{ marginRight: 4 }} />
                    <Text style={styles.hostManage__delegatedFromText_01}>
                      Ủy quyền bởi: {del.senderEmail} ({del.durationHours}h)
                    </Text>
                  </View>

                  <View style={styles.hostManage__pillsRow_01}>
                    <View style={styles.hostManage__metaPill_01}>
                      <Ionicons name="location-outline" size={14} color={COLORS.textMuted} style={{ marginRight: 4 }} />
                      <Text style={styles.hostManage__metaPillText_01}>{roomName}</Text>
                    </View>
                    {del.template ? (
                      <View style={styles.hostManage__metaPill_01}>
                        <MaterialCommunityIcons name="timer-outline" size={14} color={COLORS.textMuted} style={{ marginRight: 4 }} />
                        <Text style={styles.hostManage__metaPillText_01}>{del.template.durationMinutes} phút</Text>
                      </View>
                    ) : null}
                  </View>

                  <TouchableOpacity
                    style={[styles.hostManage__startButton_01, { backgroundColor: "#0284C7" }]}
                    onPress={() => {
                      if (del.session && del.session.status === "ACTIVE") {
                        setActiveSession(del.session.id);
                        router.push({
                          pathname: "/(host)/session",
                          params: { sessionId: String(del.session.id) },
                        });
                      } else if (del.template) {
                        void handleStartLiveSession(del.template.id, del.template.title);
                      }
                    }}
                    activeOpacity={0.88}
                  >
                    <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.hostManage__startButtonText_01}>
                      {del.session?.status === "ACTIVE" ? "Vào theo dõi ca dạy thay" : "Chủ trì ca dạy thay"}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        ) : !token && localReceivedTemplates.length > 0 ? (
          <View style={styles.hostManage__receivedSection_01}>
            <View style={styles.hostManage__sectionHeader_01}>
              <Ionicons name="git-pull-request-outline" size={17} color="#0284C7" style={{ marginRight: 6 }} />
              <Text style={[styles.hostManage__sectionTitle_01, { color: "#0369A1" }]}>
                Ca học được ủy quyền nhận
              </Text>
            </View>

            {localReceivedTemplates.map((item) => (
              <View
                key={`received-${item.id}`}
                style={[styles.hostManage__card_01, styles.hostManage__receivedCard_01]}
              >
                <View style={styles.hostManage__cardHeaderRow_01}>
                  <Text style={styles.hostManage__courseTitle_01} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <View style={styles.hostManage__receivedBadge_01}>
                    <Text style={styles.hostManage__receivedBadgeText_01}>Được ủy quyền</Text>
                  </View>
                </View>

                <View style={styles.hostManage__delegatedFromRow_01}>
                  <Ionicons name="person-outline" size={13} color="#0369A1" style={{ marginRight: 4 }} />
                  <Text style={styles.hostManage__delegatedFromText_01}>
                    Ủy quyền bởi: {item.delegatedFromEmail} ({item.delegatedHours}h)
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.hostManage__startButton_01, { backgroundColor: "#0284C7" }]}
                  onPress={() => handleStartDemoSession(item)}
                  activeOpacity={0.88}
                >
                  <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.hostManage__startButtonText_01}>Chủ trì ca dạy thay</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}

        {/* Bottom Section: Create New Template Button & Security Note */}
        <View style={styles.hostManage__bottomSection_01}>
          <TouchableOpacity
            style={styles.hostManage__createTemplateButton_01}
            onPress={() => router.push("/(host)/create-template")}
            activeOpacity={0.85}
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color="#334155"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.hostManage__createTemplateButtonText_01}>
              Tạo mẫu lớp học mới
            </Text>
          </TouchableOpacity>

          <View style={styles.hostManage__securityNotice_01}>
            <Ionicons
              name="lock-closed-outline"
              size={14}
              color={COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text style={styles.hostManage__securityNoticeText_01}>
              Được mã hóa xác thực thiết bị và định vị cục bộ
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Delegation Modal */}
      <DelegationModal
        visible={isDelegationOpen}
        onClose={() => setIsDelegationOpen(false)}
        onDelegate={handleDelegateConfirm}
        targetTitle={selectedTemplate?.title}
      />

      {/* Conflict Modal when Host already has an active session */}
      <CustomAlertModal
        visible={Boolean(conflictSession)}
        onClose={() => setConflictSession(null)}
        onConfirm={() => {
          if (!conflictSession) return;
          const targetId = conflictSession.sessionId;
          setConflictSession(null);
          setActiveSession(targetId);
          router.push({
            pathname: "/(host)/session",
            params: { sessionId: String(targetId) },
          });
        }}
        title="Đang có phiên điểm danh mở"
        message={`Bạn đang mở phiên "${conflictSession?.title || ""}" (Mã ${conflictSession?.sessionCode || ""}). Bạn có muốn quay lại phiên đó ngay không?`}
        type="info"
        confirmText="Vào phiên đang mở"
        cancelText="Đóng"
      />

      {/* Logout Confirmation */}
      <CustomAlertModal
        visible={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={() => void handleConfirmLogout()}
        title="Đăng xuất tài khoản"
        message="Bạn có muốn đăng xuất khỏi tài khoản Giảng viên hiện tại?"
        type="warning"
        confirmText="Đăng xuất"
        cancelText="Hủy"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hostManage__container_01: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  hostManage__scrollContent_01: {
    paddingHorizontal: 20,
    paddingTop: 52,
    paddingBottom: 42,
  },
  hostManage__header_01: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  hostManage__titleGroup_01: {
    flex: 1,
  },
  hostManage__title_01: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    color: COLORS.textDark,
    letterSpacing: -0.5,
  },
  hostManage__dateBadge_01: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 7,
  },
  hostManage__dateBadgeText_01: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  hostProfileSubtext: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.primaryGreenDark,
    marginTop: 6,
  },
  hostManage__avatarWrapper_01: {
    position: "relative",
    marginLeft: 12,
  },
  hostManage__avatarCircle_01: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.cardDark,
    alignItems: "center",
    justifyContent: "center",
  },
  hostManage__onlineDot_01: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: COLORS.primaryGreen,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
  },
  authNoticeCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: 16,
    gap: 10,
  },
  authNoticeTextGroup: {
    flex: 1,
  },
  authNoticeTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: "#1E3A8A",
    marginBottom: 2,
  },
  authNoticeDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
    color: "#1E40AF",
  },
  authNoticeButton: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  authNoticeButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  activeRecoveryBanner: {
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.xl,
    padding: 18,
    marginBottom: 18,
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  activeRecoveryTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  liveDotPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primaryGreen,
    marginRight: 7,
  },
  activeRecoveryTag: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: COLORS.primaryGreen,
  },
  activeRecoveryTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    color: "#FFFFFF",
    marginBottom: 8,
  },
  activeRecoveryFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  activeRecoveryMeta: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textSubtle,
    flex: 1,
  },
  activeRecoveryCta: {
    flexDirection: "row",
    alignItems: "center",
  },
  activeRecoveryCtaText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.primaryGreen,
  },
  hostManage__sectionHeader_01: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    marginTop: 6,
  },
  hostManage__sectionTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
  },
  hostManage__cardsContainer_01: {
    gap: 16,
    marginBottom: 16,
  },
  hostManage__card_01: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.lg,
    padding: 20,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 16,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hostManage__receivedSection_01: {
    marginBottom: 16,
    gap: 12,
  },
  hostManage__receivedCard_01: {
    borderColor: "#BAE6FD",
    backgroundColor: "#F0F9FF",
  },
  hostManage__cardHeaderRow_01: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  hostManage__courseTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    lineHeight: 23,
    color: COLORS.textDark,
    flex: 1,
    flexShrink: 1,
  },
  hostManage__shiftBadge_01: {
    backgroundColor: "#F1F5F9",
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  hostManage__shiftBadgeText_01: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  hostManage__receivedBadge_01: {
    backgroundColor: "#E0F2FE",
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  hostManage__receivedBadgeText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: "#0284C7",
  },
  hostManage__delegatedFromRow_01: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  hostManage__delegatedFromText_01: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#0369A1",
    flex: 1,
  },
  hostManage__pillsRow_01: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  hostManage__metaPill_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  hostManage__metaPillText_01: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  hostManage__beaconRow_01: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  hostManage__beaconDot_01: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  hostManage__beaconText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    flex: 1,
  },
  hostManage__startButton_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.full,
    paddingVertical: 15,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  hostManage__startButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
  hostManage__delegateLink_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginTop: 4,
  },
  hostManage__delegateLinkText_01: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  hostManage__delegatedBanner_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  hostManage__delegatedInfo_01: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 8,
  },
  hostManage__delegatedBannerText_01: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: "#0369A1",
    flex: 1,
  },
  hostManage__revokeBtn_01: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  hostManage__revokeBtnText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: "#0284C7",
  },
  hostManage__bottomSection_01: {
    marginTop: 6,
    gap: 14,
  },
  hostManage__createTemplateButton_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: RADIUS.full,
    paddingVertical: 16,
  },
  hostManage__createTemplateButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#334155",
  },
  hostManage__securityNotice_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  hostManage__securityNoticeText_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
