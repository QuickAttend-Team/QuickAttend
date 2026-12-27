import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSessionStore } from "../src/stores/sessionStore";
import { ApiClientError, authApi, sessionsApi } from "../src/services/realtimeApi";
import {
  flushPendingCloseSession,
  getPendingCloseSessionId,
} from "../src/services/pendingSessionClose";
import {
  isRecoverableHostSession,
  isPersistedSessionStillValid,
} from "../src/utils/sessionRecovery";
import { FONTS, COLORS, RADIUS } from "../src/theme/typography";

export default function HomeScreen() {
  const router = useRouter();
  const hydrateSession = useSessionStore((state) => state.hydrateSession);
  const setAuthSession = useSessionStore((state) => state.setAuthSession);
  const setActiveSession = useSessionStore((state) => state.setActiveSession);
  const clearSession = useSessionStore((state) => state.clearSession);

  const [checkingSession, setCheckingSession] = useState(true);
  const [statusMessage, setStatusMessage] = useState("Đang khôi phục phiên làm việc...");

  useEffect(() => {
    let mounted = true;

    async function restoreAndRoute() {
      try {
        const persisted = await hydrateSession();
        if (!persisted.token) {
          if (mounted) setCheckingSession(false);
          return;
        }

        let role = persisted.userRole;

        try {
          const profile = await authApi.me(persisted.token);
          await setAuthSession(persisted.token, profile);
          role = profile.role === "ROLE_GUEST" ? "ROLE_GUEST" : "ROLE_HOST";
        } catch (err) {
          if (!(err instanceof ApiClientError && err.isNetworkError)) throw err;
          // Offline fallback: keep persisted role so user can still access offline queue / UI
        }

        if (!mounted) return;

        if (role === "ROLE_HOST") {
          setStatusMessage("Đang kiểm tra phiên điểm danh đang mở...");
          await flushPendingCloseSession(persisted.token);
          const pendingCloseId = await getPendingCloseSessionId();

          try {
            const { activeSession } = await sessionsApi.getActiveForHost(persisted.token);
            if (!mounted) return;

            if (isRecoverableHostSession(activeSession, pendingCloseId)) {
              const recoverable = activeSession!;
              setActiveSession(recoverable.id, recoverable.endsAt);
              router.replace({
                pathname: "/(host)/session",
                params: {
                  sessionId: String(recoverable.id),
                  sessionCode: recoverable.sessionCode,
                  title: recoverable.title,
                  roomName: recoverable.roomName,
                  duration: String(recoverable.durationMinutes),
                  endsAt: recoverable.endsAt,
                },
              });
              return;
            }
          } catch (err) {
            if (!mounted) return;
            if (!(err instanceof ApiClientError && err.isNetworkError)) throw err;
            // Offline fallback: only reopen persisted session if not closed/expired
            if (
              isPersistedSessionStillValid(
                persisted.activeSessionId,
                persisted.activeSessionEndsAt,
                pendingCloseId
              )
            ) {
              router.replace({
                pathname: "/(host)/session",
                params: {
                  sessionId: String(persisted.activeSessionId),
                  endsAt: persisted.activeSessionEndsAt ?? "",
                },
              });
              return;
            }
          }

          setActiveSession(null);
          router.replace("/(host)");
          return;
        }

        if (role === "ROLE_GUEST") {
          router.replace("/(guest)");
          return;
        }

        setCheckingSession(false);
      } catch (err) {
        if (!mounted) return;
        // Either request can reject a token, even after a successful profile lookup.
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          await clearSession();
          if (mounted) {
            router.replace({
              pathname: "/(auth)/login",
              params: { reason: "session_expired" },
            });
          }
          return;
        }
        if (mounted) setCheckingSession(false);
      }
    }

    void restoreAndRoute();
    return () => {
      mounted = false;
    };
  }, [clearSession, hydrateSession, router, setActiveSession, setAuthSession]);

  if (checkingSession) {
    return (
      <View style={styles.splashContainer}>
        <View style={styles.logoRow}>
          <View style={styles.logoIconCircle}>
            <Ionicons name="stopwatch-outline" size={22} color="#FFFFFF" />
            <View style={styles.logoAccentDot} />
          </View>
          <Text style={styles.logoText}>
            quickattend<Text style={styles.logoDot}>.</Text>
          </Text>
        </View>
        <ActivityIndicator size="large" color={COLORS.primaryGreen} style={{ marginTop: 24 }} />
        <Text style={styles.splashHint}>{statusMessage}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand Header */}
        <View style={styles.heroHeader}>
          <View style={styles.logoRow}>
            <View style={styles.logoIconCircle}>
              <Ionicons name="stopwatch-outline" size={22} color="#FFFFFF" />
              <View style={styles.logoAccentDot} />
            </View>
            <Text style={styles.logoText}>
              quickattend<Text style={styles.logoDot}>.</Text>
            </Text>
          </View>

          <Text style={styles.title}>Điểm danh một chạm, chuẩn xác từng giây</Text>
          <Text style={styles.subtitle}>
            Xác thực vị trí lớp học, định danh thiết bị và bàn giao dạy thay nhanh chóng.
          </Text>
        </View>

        {/* Feature Highlights */}
        <View style={styles.featureCard}>
          <View style={styles.featureRow}>
            <View style={styles.featureIconBadge}>
              <Ionicons name="flash-outline" size={18} color={COLORS.primaryGreenDark} />
            </View>
            <View style={styles.featureTextWrap}>
              <Text style={styles.featureTitle}>Mở phiên và điểm danh nhanh</Text>
              <Text style={styles.featureDesc}>Giảng viên tạo ca và sinh viên xác nhận chỉ với một chạm.</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.featureRow}>
            <View style={styles.featureIconBadge}>
              <MaterialCommunityIcons name="shield-check-outline" size={18} color={COLORS.primaryGreenDark} />
            </View>
            <View style={styles.featureTextWrap}>
              <Text style={styles.featureTitle}>Chống điểm danh hộ</Text>
              <Text style={styles.featureDesc}>Kiểm tra phạm vi lớp học, khóa thiết bị và hỗ trợ lưu ngoại tuyến.</Text>
            </View>
          </View>
        </View>

        {/* Primary Auth Actions */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.button, styles.primaryButton]}
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.88}
          >
            <Ionicons name="log-in-outline" size={19} color={COLORS.primaryGreen} style={{ marginRight: 8 }} />
            <Text style={styles.primaryButtonText}>Đăng nhập</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.85}
          >
            <Ionicons name="person-add-outline" size={18} color={COLORS.textDark} style={{ marginRight: 8 }} />
            <Text style={styles.secondaryButtonText}>Đăng ký</Text>
          </TouchableOpacity>
        </View>

        {/* Subtle Role Preview Section */}
        <View style={styles.previewSection}>
          <Text style={styles.previewCaption}>XEM NHANH GIAO DIỆN</Text>
          <View style={styles.previewRow}>
            <TouchableOpacity
              style={styles.previewChip}
              onPress={() => router.push("/(host)")}
              activeOpacity={0.8}
            >
              <Ionicons name="school-outline" size={15} color={COLORS.textMuted} style={{ marginRight: 6 }} />
              <Text style={styles.previewChipText}>Giảng viên</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.previewChip}
              onPress={() => router.push("/(guest)")}
              activeOpacity={0.8}
            >
              <Ionicons name="person-outline" size={15} color={COLORS.textMuted} style={{ marginRight: 6 }} />
              <Text style={styles.previewChipText}>Sinh viên</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  splashHint: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 12,
    textAlign: "center",
  },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 36,
  },
  heroHeader: {
    marginBottom: 24,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
  },
  logoIconCircle: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.cardDark,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    position: "relative",
  },
  logoAccentDot: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primaryGreen,
  },
  logoText: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    color: COLORS.textDark,
    letterSpacing: -0.6,
  },
  logoDot: {
    color: COLORS.primaryGreen,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    lineHeight: 34,
    color: COLORS.textDark,
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.textMuted,
  },
  featureCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 24,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  featureIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    marginTop: 2,
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
    marginBottom: 2,
  },
  featureDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },
  buttonContainer: {
    width: "100%",
    gap: 12,
  },
  button: {
    flexDirection: "row",
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButton: {
    backgroundColor: COLORS.cardDark,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  primaryButtonText: {
    fontFamily: FONTS.bold,
    color: "#FFFFFF",
    fontSize: 15,
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
  },
  secondaryButtonText: {
    fontFamily: FONTS.bold,
    color: COLORS.textDark,
    fontSize: 14,
  },
  previewSection: {
    marginTop: 28,
    alignItems: "center",
  },
  previewCaption: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: COLORS.textSubtle,
    marginBottom: 10,
  },
  previewRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  previewChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  previewChipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
