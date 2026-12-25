import React, { useEffect, useState } from "react";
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
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import {
  EDU_EMAIL_REGEX,
  registerGuestSchema,
  registerHostSchema,
} from "@quickattend/contracts";
import { getHardwareDeviceIdentifier, type DeviceInfo } from "../../src/services/deviceBinding";
import { ApiClientError, authApi } from "../../src/services/realtimeApi";
import { useSessionStore } from "../../src/stores/sessionStore";
import { useRealtimeNetworkSync } from "../../src/hooks/useRealtimeNetworkSync";
import { OfflineBanner } from "../../src/components/AppStateViews";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

type RegisterRoleTab = "GUEST" | "HOST";

interface RegisterFieldErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

function maskDeviceUuid(uuid: string): string {
  if (uuid.length <= 12) return uuid;
  return `${uuid.slice(0, 8)}•••${uuid.slice(-4)}`;
}

export default function RegisterScreen() {
  const router = useRouter();
  const setAuthSession = useSessionStore((state) => state.setAuthSession);
  const { isOnline } = useRealtimeNetworkSync(null);

  const [roleTab, setRoleTab] = useState<RegisterRoleTab>("GUEST");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [loadingDevice, setLoadingDevice] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadDevice() {
      try {
        const info = await getHardwareDeviceIdentifier();
        if (mounted) setDeviceInfo(info);
      } finally {
        if (mounted) setLoadingDevice(false);
      }
    }
    void loadDevice();
    return () => {
      mounted = false;
    };
  }, []);

  const clearFieldError = (field: keyof RegisterFieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) setFormError(null);
  };

  const handleSwitchRole = (nextRole: RegisterRoleTab) => {
    setRoleTab(nextRole);
    setFieldErrors({});
    setFormError(null);
  };

  const handleRegister = async () => {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const nextErrors: RegisterFieldErrors = {};

    if (roleTab === "HOST") {
      const parsed = registerHostSchema.safeParse({
        fullName: cleanName,
        email: cleanEmail,
        password,
        phone: cleanPhone || undefined,
      });

      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path[0];
          if (key === "fullName" && !nextErrors.fullName) nextErrors.fullName = issue.message;
          if (key === "email" && !nextErrors.email) nextErrors.email = issue.message;
          if (key === "password" && !nextErrors.password) nextErrors.password = issue.message;
        }
      }
    } else {
      const activeDevice = deviceInfo ?? (await getHardwareDeviceIdentifier());
      setDeviceInfo(activeDevice);

      const parsed = registerGuestSchema.safeParse({
        fullName: cleanName,
        email: cleanEmail,
        password,
        deviceUuid: activeDevice.deviceUuid,
        deviceName: activeDevice.deviceName,
        platform: activeDevice.platform,
      });

      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path[0];
          if (key === "fullName" && !nextErrors.fullName) nextErrors.fullName = issue.message;
          if (key === "email" && !nextErrors.email) nextErrors.email = issue.message;
          if (key === "password" && !nextErrors.password) nextErrors.password = issue.message;
        }
      }
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Vui lòng nhập lại mật khẩu xác nhận.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Mật khẩu xác nhận không khớp.";
    }

    setFieldErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    if (!isOnline) {
      setFormError("Thiết bị đang ngoại tuyến. Vui lòng kết nối mạng để tạo tài khoản.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (roleTab === "HOST") {
        const res = await authApi.registerHost({
          fullName: cleanName,
          email: cleanEmail,
          password,
          phone: cleanPhone || undefined,
        });
        await setAuthSession(res.token, res.user);
        router.replace("/(host)");
      } else {
        const activeDevice = deviceInfo ?? (await getHardwareDeviceIdentifier());
        const res = await authApi.registerGuest({
          fullName: cleanName,
          email: cleanEmail,
          password,
          deviceUuid: activeDevice.deviceUuid,
          deviceName: activeDevice.deviceName,
          platform: activeDevice.platform,
        });
        await setAuthSession(res.token, res.user);
        router.replace("/(guest)");
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.details?.issues?.length) {
          const serverErrors: RegisterFieldErrors = {};
          for (const issue of err.details.issues) {
            if (issue.path === "fullName") serverErrors.fullName = issue.message;
            if (issue.path === "email") serverErrors.email = issue.message;
            if (issue.path === "password") serverErrors.password = issue.message;
          }
          setFieldErrors(serverErrors);
        }
        setFormError(err.message);
      } else {
        setFormError("Đăng ký thất bại do lỗi không xác định. Vui lòng thử lại.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isHostEmailValid = roleTab === "HOST" && EDU_EMAIL_REGEX.test(email.trim());

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.textDark} />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>Đăng ký tài khoản</Text>
          <View style={{ width: 40 }} />
        </View>

        <OfflineBanner isOnline={isOnline} />

        {/* Role Selector */}
        <View style={styles.segmentedControl}>
          <TouchableOpacity
            style={[styles.segmentItem, roleTab === "GUEST" && styles.segmentItemActive]}
            onPress={() => handleSwitchRole("GUEST")}
            activeOpacity={0.85}
          >
            <Ionicons
              name="person-outline"
              size={16}
              color={roleTab === "GUEST" ? "#FFFFFF" : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.segmentText, roleTab === "GUEST" && styles.segmentTextActive]}>
              Sinh viên (Guest)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentItem, roleTab === "HOST" && styles.segmentItemActive]}
            onPress={() => handleSwitchRole("HOST")}
            activeOpacity={0.85}
          >
            <Ionicons
              name="school-outline"
              size={16}
              color={roleTab === "HOST" ? "#FFFFFF" : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.segmentText, roleTab === "HOST" && styles.segmentTextActive]}>
              Giảng viên (Host)
            </Text>
          </TouchableOpacity>
        </View>

        {/* Role Context Banner */}
        <View style={styles.roleContextCard}>
          <Ionicons
            name={roleTab === "HOST" ? "shield-checkmark-outline" : "phone-portrait-outline"}
            size={18}
            color={COLORS.primaryGreenDark}
            style={{ marginRight: 10, marginTop: 1 }}
          />
          <Text style={styles.roleContextText}>
            {roleTab === "HOST"
              ? "Tài khoản Giảng viên yêu cầu email trường có đuôi .edu hoặc .edu.vn để tự động cấp quyền mở phiên."
              : "Tài khoản Sinh viên sẽ tự động gắn khóa phần cứng (Hardware UUID) với điện thoại này để chống điểm danh hộ."}
          </Text>
        </View>

        {/* Main Form Card */}
        <View style={styles.card}>
          {formError ? (
            <View style={styles.errorAlertBox} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={18} color={COLORS.dangerRed} style={{ marginRight: 8, marginTop: 1 }} />
              <Text style={styles.errorAlertText}>{formError}</Text>
            </View>
          ) : null}

          {/* Full Name */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>HỌ VÀ TÊN *</Text>
            <View style={[styles.inputWrapper, fieldErrors.fullName ? styles.inputWrapperError : null]}>
              <Ionicons
                name="person-outline"
                size={18}
                color={fieldErrors.fullName ? COLORS.dangerRed : COLORS.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={roleTab === "HOST" ? "VD: TS. Nguyễn Văn An" : "VD: Ngô Võ Gia Minh"}
                placeholderTextColor={COLORS.textSubtle}
                value={fullName}
                onChangeText={(text) => {
                  setFullName(text);
                  clearFieldError("fullName");
                }}
                editable={!isSubmitting}
              />
            </View>
            {fieldErrors.fullName ? (
              <Text style={styles.inlineError}>{fieldErrors.fullName}</Text>
            ) : null}
          </View>

          {/* Email */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>
                {roleTab === "HOST" ? "EMAIL TRƯỜNG (.EDU / .EDU.VN) *" : "EMAIL SINH VIÊN *"}
              </Text>
              {isHostEmailValid ? (
                <Text style={styles.validDomainBadge}>✓ Hợp lệ</Text>
              ) : null}
            </View>
            <View style={[styles.inputWrapper, fieldErrors.email ? styles.inputWrapperError : null]}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={fieldErrors.email ? COLORS.dangerRed : COLORS.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={
                  roleTab === "HOST" ? "VD: giangvien@hcmut.edu.vn" : "VD: minh.ngo@hcmut.edu.vn"
                }
                placeholderTextColor={COLORS.textSubtle}
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  clearFieldError("email");
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!isSubmitting}
              />
            </View>
            {fieldErrors.email ? (
              <Text style={styles.inlineError}>{fieldErrors.email}</Text>
            ) : null}
          </View>

          {/* Optional Phone for Host */}
          {roleTab === "HOST" ? (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>SỐ ĐIỆN THOẠI (TÙY CHỌN)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="call-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="VD: 0901234567"
                  placeholderTextColor={COLORS.textSubtle}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  editable={!isSubmitting}
                />
              </View>
            </View>
          ) : null}

          {/* Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>MẬT KHẨU (TỐI THIỂU 8 KÝ TỰ) *</Text>
            <View style={[styles.inputWrapper, fieldErrors.password ? styles.inputWrapperError : null]}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={fieldErrors.password ? COLORS.dangerRed : COLORS.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Nhập mật khẩu từ 8 ký tự"
                placeholderTextColor={COLORS.textSubtle}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  clearFieldError("password");
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isSubmitting}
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

          {/* Confirm Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>XÁC NHẬN MẬT KHẨU *</Text>
            <View
              style={[
                styles.inputWrapper,
                fieldErrors.confirmPassword ? styles.inputWrapperError : null,
              ]}
            >
              <Ionicons
                name="shield-outline"
                size={18}
                color={fieldErrors.confirmPassword ? COLORS.dangerRed : COLORS.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Nhập lại mật khẩu"
                placeholderTextColor={COLORS.textSubtle}
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  clearFieldError("confirmPassword");
                }}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isSubmitting}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                style={styles.eyeButton}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showConfirmPassword ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"}
              >
                <Ionicons
                  name={showConfirmPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>
            {fieldErrors.confirmPassword ? (
              <Text style={styles.inlineError}>{fieldErrors.confirmPassword}</Text>
            ) : null}
          </View>

          {/* Hardware UUID Auto-Binding Box for Guest */}
          {roleTab === "GUEST" ? (
            <View style={styles.deviceCard}>
              <View style={styles.deviceCardHeader}>
                <MaterialCommunityIcons
                  name="cellphone-lock"
                  size={18}
                  color={COLORS.primaryGreenDark}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.deviceCardTitle}>Khóa phần cứng (Hardware UUID)</Text>
                <View style={styles.deviceReadyBadge}>
                  <Text style={styles.deviceReadyBadgeText}>Tự động</Text>
                </View>
              </View>

              {loadingDevice ? (
                <View style={styles.deviceLoadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primaryGreenDark} />
                  <Text style={styles.deviceMetaText}>Đang trích xuất mã định danh thiết bị...</Text>
                </View>
              ) : (
                <View style={styles.deviceMetaGroup}>
                  <Text style={styles.deviceMetaText}>
                    Thiết bị: <Text style={styles.deviceMetaBold}>{deviceInfo?.deviceName || "Mobile Device"}</Text> ({deviceInfo?.platform || "ANDROID"})
                  </Text>
                  <Text style={styles.deviceMetaText}>
                    Mã UUID: <Text style={styles.deviceMetaMono}>{deviceInfo ? maskDeviceUuid(deviceInfo.deviceUuid) : "Đang khởi tạo"}</Text>
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {/* Register CTA */}
          <TouchableOpacity
            style={[styles.submitButton, (isSubmitting || (roleTab === "GUEST" && loadingDevice)) && styles.submitButtonDisabled]}
            onPress={() => void handleRegister()}
            disabled={isSubmitting || (roleTab === "GUEST" && loadingDevice)}
            activeOpacity={0.88}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Text style={styles.submitButtonText}>
                  {roleTab === "HOST" ? "ĐĂNG KÝ GIẢNG VIÊN" : "ĐĂNG KÝ & LIÊN KẾT THIẾT BỊ"}
                </Text>
                <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.primaryGreen} style={{ marginLeft: 8 }} />
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Back to Login */}
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Đã có tài khoản?</Text>
          <TouchableOpacity onPress={() => router.replace("/(auth)/login")} disabled={isSubmitting}>
            <Text style={styles.footerLink}>Đăng nhập</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 52,
    paddingBottom: 38,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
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
  topBarTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
  },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    borderRadius: RADIUS.full,
    padding: 4,
    marginBottom: 14,
  },
  segmentItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
  },
  segmentItemActive: {
    backgroundColor: COLORS.cardDark,
  },
  segmentText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  segmentTextActive: {
    color: "#FFFFFF",
    fontFamily: FONTS.bold,
  },
  roleContextCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#ECFDF5",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "#A7F3D0",
    padding: 12,
    marginBottom: 16,
  },
  roleContextText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 18,
    color: "#065F46",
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
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  label: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    letterSpacing: 0.5,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  validDomainBadge: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.primaryGreenDark,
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
    minHeight: 50,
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
    paddingVertical: 11,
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
  deviceCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 13,
    marginBottom: 16,
  },
  deviceCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  deviceCardTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.textDark,
  },
  deviceReadyBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  deviceReadyBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: "#15803D",
  },
  deviceLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  deviceMetaGroup: {
    gap: 3,
  },
  deviceMetaText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  deviceMetaBold: {
    fontFamily: FONTS.semiBold,
    color: COLORS.textDark,
  },
  deviceMetaMono: {
    fontFamily: FONTS.bold,
    color: COLORS.primaryGreenDark,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.cardDark,
    borderRadius: RADIUS.full,
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginTop: 4,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    letterSpacing: 0.5,
    color: "#FFFFFF",
    textAlign: "center",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 22,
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
