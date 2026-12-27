import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EDU_EMAIL_REGEX } from "@quickattend/contracts";
import { FONTS, COLORS, RADIUS } from "../theme/typography";

export interface DelegationModalProps {
  visible: boolean;
  onClose: () => void;
  onDelegate: (email: string, hours: number) => Promise<void> | void;
  targetTitle?: string;
}

export function DelegationModal({
  visible,
  onClose,
  onDelegate,
  targetTitle,
}: DelegationModalProps) {
  const [email, setEmail] = useState("");
  const [hours, setHours] = useState(4);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = () => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setEmail("");
    onClose();
  };

  const handleSubmit = async () => {
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setErrorMessage("Vui lòng nhập email giảng viên dạy thay.");
      return;
    }

    if (!EDU_EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage("Email giảng viên phải có đuôi .edu hoặc .edu.vn.");
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      await onDelegate(trimmedEmail, hours);
      setEmail("");
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể bàn giao quyền lúc này.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.notch} />

          <View style={styles.headerRow}>
            <Text style={styles.title}>Bàn giao quyền dạy thay</Text>
            <TouchableOpacity onPress={handleClose} disabled={isSubmitting} hitSlop={10}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          {targetTitle ? (
            <Text style={styles.subtitle}>{targetTitle}</Text>
          ) : null}

          <Text style={styles.inputLabel}>Email giảng viên nhận</Text>
          <TextInput
            style={[styles.input, errorMessage ? styles.inputError : null]}
            placeholder="giangvien@hcmut.edu.vn"
            placeholderTextColor={COLORS.textSubtle}
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errorMessage) setErrorMessage(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!isSubmitting}
          />

          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}

          <View style={styles.durationRow}>
            <Text style={styles.durationLabel}>Thời hạn</Text>
            <View style={styles.chipRow}>
              {[2, 4, 8, 24].map((h) => (
                <TouchableOpacity
                  key={h}
                  disabled={isSubmitting}
                  style={[styles.chip, hours === h && styles.chipActive]}
                  onPress={() => setHours(h)}
                >
                  <Text style={[styles.chipText, hours === h && styles.chipTextActive]}>
                    {h} giờ
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              <Text style={styles.cancelText}>Hủy</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              activeOpacity={0.88}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.submitText}>Xác nhận</Text>
              )}
            </TouchableOpacity>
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
  },
  notch: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 16,
    lineHeight: 19,
  },
  inputLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontFamily: FONTS.medium,
    fontSize: 15,
    color: COLORS.textDark,
    backgroundColor: COLORS.background,
  },
  inputError: {
    borderColor: COLORS.dangerRed,
    backgroundColor: "#FFF5F5",
  },
  errorText: {
    fontFamily: FONTS.medium,
    color: COLORS.dangerRed,
    fontSize: 12,
    marginTop: 6,
  },
  durationRow: {
    marginTop: 16,
    marginBottom: 22,
  },
  durationLabel: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.pillInactiveBg,
  },
  chipActive: {
    backgroundColor: COLORS.cardDark,
  },
  chipText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: COLORS.pillInactiveText,
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.pillInactiveBg,
  },
  cancelText: {
    fontFamily: FONTS.semiBold,
    color: COLORS.pillInactiveText,
    fontSize: 14,
  },
  submitBtn: {
    flex: 1.5,
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.cardDark,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontFamily: FONTS.bold,
    color: "#FFFFFF",
    fontSize: 14,
  },
});
