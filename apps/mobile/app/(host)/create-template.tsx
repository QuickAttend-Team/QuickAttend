import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  ActivityIndicator,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocation } from "../../src/hooks/useLocation";
import { useRealtimeNetworkSync } from "../../src/hooks/useRealtimeNetworkSync";
import { useTemplateStore } from "../../src/stores/templateStore";
import { useSessionStore } from "../../src/stores/sessionStore";
import { templatesApi } from "../../src/services/realtimeApi";
import { CustomAlertModal } from "../../src/components/CustomAlertModal";
import { OfflineBanner } from "../../src/components/AppStateViews";
import { FONTS, COLORS, RADIUS } from "../../src/theme/typography";

export default function CreateTemplateScreen() {
  const router = useRouter();
  const { getCurrentLocation, loading: locationLoading } = useLocation();
  const addTemplate = useTemplateStore((state) => state.addTemplate);
  const token = useSessionStore((state) => state.token);
  const { isOnline } = useRealtimeNetworkSync(null);

  const [title, setTitle] = useState("Phát triển Ứng dụng Di động - CO3043");
  const [roomName, setRoomName] = useState("Phòng H6-602");
  const [radiusMeters, setRadiusMeters] = useState<20 | 50 | 100>(50);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>({
    latitude: 10.7725,
    longitude: 106.6578,
  });
  const [locationName, setLocationName] = useState("Cơ sở Lý Thường Kiệt");
  const [requireRealtimeGps, setRequireRealtimeGps] = useState(true);
  const [lockDevice, setLockDevice] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [isSaving, setIsSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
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

  const handleFetchCurrentLocation = async () => {
    const loc = await getCurrentLocation();
    if (loc) {
      setCoords({
        latitude: parseFloat(loc.latitude.toFixed(6)),
        longitude: parseFloat(loc.longitude.toFixed(6)),
      });
      setLocationName("Tọa độ thiết bị hiện tại");
    } else {
      setAlertConfig({
        visible: true,
        title: "Lỗi vị trí GPS",
        message:
          "Không thể truy cập GPS. Vui lòng bật Dịch vụ Vị trí và cấp quyền định vị cho ứng dụng trong Cài đặt.",
        type: "warning",
        confirmText: "Mở Cài đặt",
        cancelText: "Đóng",
        onConfirm: () => {
          setAlertConfig((prev) => ({ ...prev, visible: false }));
          void Linking.openSettings();
        },
      });
    }
  };

  const handleSaveTemplate = async () => {
    const cleanTitle = title.trim();
    const cleanRoom = roomName.trim();
    let hasError = false;

    if (cleanTitle.length < 3) {
      setTitleError("Tên môn học / ca học phải có ít nhất 3 ký tự.");
      hasError = true;
    } else {
      setTitleError(null);
    }

    if (cleanRoom.length < 2) {
      setRoomError("Tên phòng học phải có ít nhất 2 ký tự.");
      hasError = true;
    } else {
      setRoomError(null);
    }

    if (hasError) return;

    const payload = {
      title: cleanTitle,
      roomName: cleanRoom,
      latitude: coords?.latitude ?? 10.7725,
      longitude: coords?.longitude ?? 106.6578,
      radiusMeters,
      durationMinutes,
    };

    if (token) {
      if (!isOnline) {
        setAlertConfig({
          visible: true,
          title: "Đang ngoại tuyến",
          message: "Cần kết nối mạng để lưu mẫu ca học lên cơ sở dữ liệu.",
          type: "warning",
          confirmText: "Đóng",
        });
        return;
      }

      setIsSaving(true);
      try {
        await templatesApi.create(token, payload);
        setAlertConfig({
          visible: true,
          title: "Lưu thành công",
          message: "Đã lưu cấu hình mẫu điểm danh lên cơ sở dữ liệu!",
          type: "success",
          confirmText: "Hoàn tất",
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            router.back();
          },
        });
      } catch (err) {
        setAlertConfig({
          visible: true,
          title: "Lưu mẫu thất bại",
          message: err instanceof Error ? err.message : "Vui lòng kiểm tra lại thông tin và thử lại.",
          type: "danger",
          confirmText: "Đóng",
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    addTemplate({
      ...payload,
      requireRealtimeGps,
      lockDevice,
    });

    setAlertConfig({
      visible: true,
      title: "Thành công",
      message: "Đã lưu cấu hình mẫu điểm danh mới!",
      type: "success",
      confirmText: "OK",
      onConfirm: () => {
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        router.back();
      },
    });
  };

  return (
    <View style={styles.hostTemplate__container_01} data-component="CreateTemplateScreen">
      {/* Header */}
      <View style={styles.hostTemplate__header_01}>
        <TouchableOpacity
          style={styles.hostTemplate__backButton_01}
          onPress={() => router.back()}
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>

        <View style={styles.hostTemplate__headerTitleGroup_01}>
          <Text style={styles.hostTemplate__headerTitle_01}>Cấu hình mẫu điểm danh</Text>
          <Text style={styles.hostTemplate__headerSubtitle_01}>Tùy chỉnh thông số phòng học & GPS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.hostTemplate__scrollContent_01}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <OfflineBanner isOnline={isOnline} />

        {/* Card 1: Môn học */}
        <View style={[styles.hostTemplate__card_01, titleError ? styles.cardErrorBorder : null]}>
          <Text style={styles.hostTemplate__cardLabel_01}>MÔN HỌC *</Text>
          <View style={styles.hostTemplate__cardInputRow_01}>
            <TextInput
              style={styles.hostTemplate__cardInput_01}
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                if (titleError) setTitleError(null);
              }}
              placeholder="VD: Phát triển Ứng dụng Di động - CO3043"
              placeholderTextColor={COLORS.textSubtle}
            />
            <Ionicons name="school-outline" size={22} color={COLORS.textSubtle} />
          </View>
          {titleError ? <Text style={styles.inlineError}>{titleError}</Text> : null}
        </View>

        {/* Card 2: Phòng học / Địa điểm */}
        <View style={[styles.hostTemplate__card_02, roomError ? styles.cardErrorBorder : null]}>
          <Text style={styles.hostTemplate__cardLabel_02}>PHÒNG HỌC / ĐỊA ĐIỂM *</Text>
          <View style={styles.hostTemplate__cardInputRow_02}>
            <TextInput
              style={styles.hostTemplate__cardInput_02}
              value={roomName}
              onChangeText={(text) => {
                setRoomName(text);
                if (roomError) setRoomError(null);
              }}
              placeholder="VD: Phòng H6-602"
              placeholderTextColor={COLORS.textSubtle}
            />
            <MaterialCommunityIcons name="door-sliding" size={22} color={COLORS.textSubtle} />
          </View>
          {roomError ? <Text style={styles.inlineError}>{roomError}</Text> : null}
        </View>

        {/* Card 3: Bán kính định vị GPS */}
        <View style={styles.hostTemplate__cardBox_01}>
          <View style={styles.hostTemplate__cardHeaderRow_01}>
            <View style={styles.hostTemplate__iconBadgeGreen_01}>
              <MaterialCommunityIcons name="map-marker-outline" size={18} color={COLORS.primaryGreenDark} />
            </View>
            <Text style={styles.hostTemplate__cardHeading_01}>Bán kính định vị GPS</Text>
          </View>

          <View style={styles.hostTemplate__pillsRow_01}>
            {([20, 50, 100] as const).map((radius) => {
              const selected = radiusMeters === radius;
              return (
                <TouchableOpacity
                  key={radius}
                  style={[
                    styles.hostTemplate__pill_01,
                    selected ? styles.hostTemplate__pillActive_01 : styles.hostTemplate__pillInactive_01,
                  ]}
                  onPress={() => setRadiusMeters(radius)}
                >
                  {selected ? (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                  ) : null}
                  <Text
                    style={[
                      styles.hostTemplate__pillText_01,
                      selected
                        ? styles.hostTemplate__pillTextActive_01
                        : styles.hostTemplate__pillTextInactive_01,
                    ]}
                  >
                    {radius === 50 ? "50m (Khuyên dùng)" : `${radius}m`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.hostTemplate__gpsButton_01}
            onPress={() => void handleFetchCurrentLocation()}
            disabled={locationLoading}
          >
            {locationLoading ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreenDark} />
            ) : (
              <>
                <MaterialCommunityIcons
                  name="crosshairs-gps"
                  size={18}
                  color={COLORS.primaryGreenDark}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.hostTemplate__gpsButtonText_01}>
                  Lấy tọa độ vị trí hiện tại của tôi
                </Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.hostTemplate__coordChip_01}>
            <View style={styles.hostTemplate__greenDot_01} />
            <Text style={styles.hostTemplate__coordText_01} numberOfLines={2}>
              <Text style={{ fontFamily: FONTS.semiBold, color: COLORS.textDark }}>Tọa độ: </Text>
              {locationName} ({coords ? `${coords.latitude}° N, ${coords.longitude}° E` : "Chưa xác định"})
            </Text>
          </View>
        </View>

        {/* Section Header: YÊU CẦU XÁC THỰC BỔ SUNG */}
        <View style={styles.hostTemplate__sectionWrap_01}>
          <Text style={styles.hostTemplate__sectionLabel_01}>YÊU CẦU XÁC THỰC & THỜI LƯỢNG</Text>
        </View>

        <View style={styles.hostTemplate__cardBox_02}>
          <View style={styles.hostTemplate__toggleRow_01}>
            <View style={styles.hostTemplate__toggleTextGroup_01}>
              <Text style={styles.hostTemplate__toggleTitle_01}>Định vị GPS thời gian thực bắt buộc</Text>
              <Text style={styles.hostTemplate__toggleSubtitle_01}>
                Sinh viên phải nằm trong bán kính đã chọn
              </Text>
            </View>
            <Switch
              value={requireRealtimeGps}
              onValueChange={setRequireRealtimeGps}
              trackColor={{ false: "#E2E8F0", true: COLORS.primaryGreen }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.hostTemplate__divider_01} />

          <View style={styles.hostTemplate__toggleRow_02}>
            <View style={styles.hostTemplate__toggleTextGroup_02}>
              <Text style={styles.hostTemplate__toggleTitle_02}>Khóa thiết bị sinh viên</Text>
              <Text style={styles.hostTemplate__toggleSubtitle_02}>
                Mỗi sinh viên chỉ điểm danh trên 1 máy (Hardware UUID)
              </Text>
            </View>
            <Switch
              value={lockDevice}
              onValueChange={setLockDevice}
              trackColor={{ false: "#E2E8F0", true: COLORS.primaryGreen }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.hostTemplate__divider_02} />

          <View style={styles.hostTemplate__durationWrap_01}>
            <Text style={styles.hostTemplate__durationLabel_01}>THỜI LƯỢNG MỞ PHIÊN MẶC ĐỊNH</Text>
            <View style={styles.hostTemplate__pillsRow_02}>
              {[5, 10, 15, 30].map((mins) => {
                const isSelected = durationMinutes === mins;
                return (
                  <TouchableOpacity
                    key={mins}
                    style={[
                      styles.hostTemplate__pill_02,
                      isSelected ? styles.hostTemplate__pillActive_02 : styles.hostTemplate__pillInactive_02,
                    ]}
                    onPress={() => setDurationMinutes(mins)}
                  >
                    {isSelected ? (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                    ) : null}
                    <Text
                      style={[
                        styles.hostTemplate__pillText_02,
                        isSelected
                          ? styles.hostTemplate__pillTextActive_02
                          : styles.hostTemplate__pillTextInactive_02,
                      ]}
                    >
                      {mins} phút
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Floating Bottom Button */}
      <View style={styles.hostTemplate__footer_01}>
        <TouchableOpacity
          style={[styles.hostTemplate__submitButton_01, isSaving && { opacity: 0.7 }]}
          onPress={() => void handleSaveTemplate()}
          disabled={isSaving}
          activeOpacity={0.88}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <MaterialCommunityIcons
                name="content-save-outline"
                size={20}
                color="#FFFFFF"
                style={{ marginRight: 8 }}
              />
              <Text style={styles.hostTemplate__submitButtonText_01}>LƯU CẤU HÌNH MẪU</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <CustomAlertModal
        visible={alertConfig.visible}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        confirmText={alertConfig.confirmText || "OK"}
        cancelText={alertConfig.cancelText}
        onConfirm={alertConfig.onConfirm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hostTemplate__container_01: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  hostTemplate__header_01: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 52,
    paddingBottom: 14,
    backgroundColor: "#F8FAFC",
  },
  hostTemplate__backButton_01: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  hostTemplate__headerTitleGroup_01: {
    flex: 1,
    marginLeft: 14,
  },
  hostTemplate__headerTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
  },
  hostTemplate__headerSubtitle_01: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  hostTemplate__scrollContent_01: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 120,
    gap: 14,
  },
  cardErrorBorder: {
    borderColor: COLORS.dangerRed,
  },
  inlineError: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.dangerRed,
    marginTop: 4,
  },
  hostTemplate__card_01: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  hostTemplate__cardLabel_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  hostTemplate__cardInputRow_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hostTemplate__cardInput_01: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
    paddingVertical: 4,
  },
  hostTemplate__card_02: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xl,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  hostTemplate__cardLabel_02: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  hostTemplate__cardInputRow_02: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hostTemplate__cardInput_02: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
    paddingVertical: 4,
  },
  hostTemplate__cardBox_01: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xxl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  hostTemplate__cardHeaderRow_01: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  hostTemplate__iconBadgeGreen_01: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    backgroundColor: "#E6F4EA",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  hostTemplate__cardHeading_01: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.textDark,
  },
  hostTemplate__pillsRow_01: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  hostTemplate__pill_01: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  hostTemplate__pillActive_01: {
    backgroundColor: COLORS.cardDark,
  },
  hostTemplate__pillInactive_01: {
    backgroundColor: "#F1F5F9",
  },
  hostTemplate__pillText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  hostTemplate__pillTextActive_01: {
    color: "#FFFFFF",
  },
  hostTemplate__pillTextInactive_01: {
    color: "#475569",
  },
  hostTemplate__gpsButton_01: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingVertical: 4,
  },
  hostTemplate__gpsButtonText_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    color: COLORS.primaryGreenDark,
  },
  hostTemplate__coordChip_01: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  hostTemplate__greenDot_01: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primaryGreen,
    marginRight: 8,
  },
  hostTemplate__coordText_01: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  hostTemplate__sectionWrap_01: {
    marginTop: 4,
    paddingHorizontal: 4,
  },
  hostTemplate__sectionLabel_01: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: "#64748B",
    letterSpacing: 0.6,
  },
  hostTemplate__cardBox_02: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.xxl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  hostTemplate__toggleRow_01: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hostTemplate__toggleTextGroup_01: {
    flex: 1,
    paddingRight: 12,
  },
  hostTemplate__toggleTitle_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
  },
  hostTemplate__toggleSubtitle_01: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  hostTemplate__divider_01: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },
  hostTemplate__toggleRow_02: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hostTemplate__toggleTextGroup_02: {
    flex: 1,
    paddingRight: 12,
  },
  hostTemplate__toggleTitle_02: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.textDark,
  },
  hostTemplate__toggleSubtitle_02: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  hostTemplate__divider_02: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },
  hostTemplate__durationWrap_01: {
    gap: 8,
  },
  hostTemplate__durationLabel_01: {
    fontFamily: FONTS.semiBold,
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  hostTemplate__pillsRow_02: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  hostTemplate__pill_02: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  hostTemplate__pillActive_02: {
    backgroundColor: COLORS.cardDark,
  },
  hostTemplate__pillInactive_02: {
    backgroundColor: "#F1F5F9",
  },
  hostTemplate__pillText_02: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
  },
  hostTemplate__pillTextActive_02: {
    color: "#FFFFFF",
  },
  hostTemplate__pillTextInactive_02: {
    color: "#475569",
  },
  hostTemplate__footer_01: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    backgroundColor: "rgba(248, 250, 252, 0.95)",
  },
  hostTemplate__submitButton_01: {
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
  hostTemplate__submitButtonText_01: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#FFFFFF",
    letterSpacing: 0.6,
  },
});
