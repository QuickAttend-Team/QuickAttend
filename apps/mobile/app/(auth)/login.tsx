import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  type TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { loginSchema } from "@quickattend/contracts";
import { getHardwareDeviceIdentifier } from "../../src/services/deviceBinding";
import { ApiClientError, authApi, sessionsApi } from "../../src/services/realtimeApi";
import { useSessionStore } from "../../src/stores/sessionStore";
import { isRecoverableHostSession } from "../../src/utils/sessionRecovery";
import { getPendingCloseSessionId } from "../../src/services/pendingSessionClose";
import { useRealtimeNetworkSync } from "../../src/hooks/useRealtimeNetworkSync";
import { OfflineBanner } from "../../src/components/AppStateViews";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

interface FieldErrors {
  email?: string;
  password?: string;
}

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ reason?: string }>();
  const setAuthSession = useSessionStore((state) => state.setAuthSession);
  const setActiveSession = useSessionStore((state) => state.setActiveSession);
  const { isOnline } = useRealtimeNetworkSync(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(() =>
    params.reason === "session_expired"
      ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
      : null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateInline = (nextEmail: string, nextPassword: string): FieldErrors => {
    const errors: FieldErrors = {};
    const parsed = loginSchema.safeParse({
      email: nextEmail.trim().toLowerCase(),
      password: nextPassword,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "email" && !errors.email) {
          errors.email = issue.message;
        }
        if (key === "password" && !errors.password) {
          errors.password = issue.message;
        }
      }
    }
    return errors;
  };

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const errors = validateInline(cleanEmail, password);
    setFieldErrors(errors);
    setFormError(null);

    if (Object.keys(errors).length > 0) {
      return;
    }

    if (!isOnline) {
      setFormError("Thiết bị đang ngoại tuyến. Vui lòng kết nối Wi-Fi hoặc 4G để đăng nhập.");
      return;
    }

    setIsSubmitting(true);
    try {
      const device = await getHardwareDeviceIdentifier();
      const response = await authApi.login({
        email: cleanEmail,
        password,
        deviceUuid: device.deviceUuid.length >= 10 ? device.deviceUuid : undefined,
      });

      await setAuthSession(response.token, response.user);

      if (response.user.role === "ROLE_GUEST") {
        router.replace("/(guest)");
        return;
      }

      // Host / Admin: check if there is already an active session to recover seamlessly
      try {
        const { activeSession } = await sessionsApi.getActiveForHost(response.token);
        if (activeSession && isRecoverableHostSession(activeSession, await getPendingCloseSessionId())) {
          setActiveSession(activeSession.id, activeSession.endsAt);
          router.replace({
            pathname: "/(host)/session",
            params: {
              sessionId: String(activeSession.id),
              endsAt: activeSession.endsAt,
              sessionCode: activeSession.sessionCode,
              title: activeSession.title,
              roomName: activeSession.roomName,
              duration: String(activeSession.durationMinutes),
            },
          });
          return;
        }
      } catch {
        // Proceed to Host dashboard if active session probe fails
      }

      setActiveSession(null);
      router.replace("/(host)");
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.details?.issues?.length) {
          const nextErrors: FieldErrors = {};
          for (const issue of err.details.issues) {
            if (issue.path === "email") nextErrors.email = issue.message;
            if (issue.path === "password") nextErrors.password = issue.message;
          }
          setFieldErrors(nextErrors);
        }
        setFormError(err.message);
      } else {
        setFormError("Đã xảy ra lỗi không xác định khi đăng nhập. Vui lòng thử lại.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* Fixed Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>

        <View style={styles.logoRow}>
          <View style={styles.logoIconCircle}>
            <Ionicons name="stopwatch-outline" size={16} color="#FFFFFF" />
            <View style={styles.logoAccentDot} />
          </View>
          <Text style={styles.logoText}>
            quickattend<Text style={styles.logoDot}>.</Text>
          </Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.centerBlock}>
            <OfflineBanner isOnline={isOnline} />

            {/* Heading */}
            <View style={styles.headerSection}>
              <Text style={styles.title}>Đăng nhập</Text>
              <Text style={styles.subtitle}>
                Dùng tài khoản giảng viên hoặc sinh viên để tiếp tục.
              </Text>
            </View>

            {/* Form Card */}
            <View style={styles.card}>
              {formError ? (
                <View style={styles.errorAlertBox} accessibilityRole="alert">
                  <Ionicons name="alert-circle" size={18} color={COLORS.dangerRed} style={{ marginRight: 8, marginTop: 1 }} />
                  <Text style={styles.errorAlertText}>{formError}</Text>
                </View>
              ) : null}

              {/* Email Field */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>EMAIL</Text>
                <View style={[styles.inputWrapper, fieldErrors.email ? styles.inputWrapperError : null]}>
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={fieldErrors.email ? COLORS.dangerRed : COLORS.textMuted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="giangvien@hcmut.edu.vn"
                    placeholderTextColor={COLORS.textSubtle}
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      if (formError) setFormError(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    editable={!isSubmitting}
                    returnKeyType="next"
                  />
                </View>
                {fieldErrors.email ? (
                  <Text style={styles.inlineError}>{fieldErrors.email}</Text>
                ) : null}
              </View>

              {/* Password Field with Eye Toggle */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>MẬT KHẨU</Text>
                <View style={[styles.inputWrapper, fieldErrors.password ? styles.inputWrapperError : null]}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={fieldErrors.password ? COLORS.dangerRed : COLORS.textMuted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="Nhập mật khẩu của bạn"
                    placeholderTextColor={COLORS.textSubtle}
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      if (formError) setFormError(null);
                    }}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="password"
                    editable={!isSubmitting}
                    returnKeyType="done"
                    onSubmitEditing={() => void handleLogin()}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    style={styles.eyeButton}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={20}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>
                {fieldErrors.password ? (
                  <Text style={styles.inlineError}>{fieldErrors.password}</Text>
                ) : null}
              </View>

              {/* Submit CTA */}
              <TouchableOpacity
                style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
                onPress={() => void handleLogin()}
                disabled={isSubmitting}
                activeOpacity={0.88}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Text style={styles.submitButtonText}>Đăng nhập</Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.primaryGreen} style={{ marginLeft: 8 }} />
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Switch to Register */}
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Chưa có tài khoản?</Text>
              <TouchableOpacity onPress={() => router.replace("/(auth)/register")} disabled={isSubmitting}>
                <Text style={styles.footerLink}>Đăng ký</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const webInputReset: TextStyle | undefined =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as unknown as TextStyle) : undefined;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 10,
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
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  logoIconCircle: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.cardDark,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    position: "relative",
  },
  logoAccentDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.primaryGreen,
  },
  logoText: {
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    color: COLORS.textDark,
    letterSpacing: -0.5,
  },
  logoDot: {
    color: COLORS.primaryGreen,
  },
  headerSection: {
    marginBottom: 22,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    color: COLORS.textDark,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  errorAlertBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 16,
  },
  errorAlertText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    color: "#B91C1C",
  },
  fieldGroup: {
    marginBottom: 16,
  },
  label: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  inputWrapperError: {
    borderColor: COLORS.dangerRed,
    backgroundColor: "#FFF5F5",
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: COLORS.textDark,
    paddingVertical: 12,
  },
  eyeButton: {
    padding: 6,
    marginLeft: 4,
  },
  inlineError: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.dangerRed,
    marginTop: 5,
    marginLeft: 2,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.full,
    paddingVertical: 16,
    marginTop: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    letterSpacing: 0.6,
    color: "#FFFFFF",
  },
  securityNote: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 18,
  },
  securityNoteText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: "#065F46",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 24,
    gap: 6,
  },
  footerText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  footerLink: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.primaryGreenDark,
  },
});
