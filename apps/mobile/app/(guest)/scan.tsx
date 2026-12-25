import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  StatusBar,
  ScrollView,
  Linking,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { FONTS, COLORS, RADIUS } from '../../src/theme/typography';
import { CustomAlertModal } from '../../src/components/CustomAlertModal';
import { useLocation, type LocationCoordinates } from '../../src/hooks/useLocation';
import {
  useRealtimeNetworkSync,
  enqueueRealtimeOfflineCheckIn,
} from '../../src/hooks/useRealtimeNetworkSync';
import { getHardwareDeviceIdentifier, type DeviceInfo } from '../../src/services/deviceBinding';
import {
  attendanceApi,
  sessionsApi,
  ApiClientError,
  type GuestActiveSessionDTO,
} from '../../src/services/realtimeApi';
import { track } from '../../src/services/monitoring';
import { useSessionStore } from '../../src/stores/sessionStore';

// Mock component simulating QR Matrix
function MockQRCodeGraphic() {
  return (
    <View style={styles.qr__container_01}>
      {/* Top-Left Finder */}
      <View style={[styles.qr__finder_01, { top: 0, left: 0 }]}>
        <View style={styles.qr__finder_inner_01} />
      </View>

      {/* Top-Right Finder */}
      <View style={[styles.qr__finder_01, { top: 0, right: 0 }]}>
        <View style={styles.qr__finder_inner_01} />
      </View>

      {/* Bottom-Left Finder */}
      <View style={[styles.qr__finder_01, { bottom: 0, left: 0 }]}>
        <View style={styles.qr__finder_inner_01} />
      </View>

      {/* Center & Random Data Blocks */}
      <View style={styles.qr__data_block_01} />
      <View style={styles.qr__data_block_02} />
      <View style={styles.qr__data_block_03} />
      <View style={styles.qr__data_block_04} />
      <View style={styles.qr__data_block_05} />
      <View style={styles.qr__data_block_06} />
      <View style={styles.qr__data_block_07} />
    </View>
  );
}

export default function QRScannerScreen() {
  const router = useRouter();
  const token = useSessionStore((state) => state.token);
  const user = useSessionStore((state) => state.user);
  const { getCurrentLocation, coords: liveCoords } = useLocation();
  const { isOnline, refreshPendingCount } = useRealtimeNetworkSync(token);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [manualCodeModalVisible, setManualCodeModalVisible] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: 'success' | 'warning' | 'danger' | 'info';
    confirmText?: string;
    cancelText?: string;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: '',
    message: '',
    type: 'info',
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

  useEffect(() => {
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  const submitSessionCheckIn = async (rawCode: string) => {
    const normalized = rawCode
      .replace(/^quickattend:\/\/session\//i, '')
      .replace(/\s+/g, '')
      .trim();
    if (!normalized) return;

    const parsedNumeric = Number.parseInt(normalized, 10);
    if (!Number.isFinite(parsedNumeric) || parsedNumeric <= 0) {
      setAlertConfig({
        visible: true,
        title: 'Mã phiên không hợp lệ',
        message: 'Vui lòng nhập hoặc quét mã phiên 6 số hợp lệ do giảng viên cung cấp.',
        type: 'warning',
      });
      setScanned(false);
      return;
    }

    setIsSubmitting(true);
    let capturedLoc: LocationCoordinates | null = null;
    let resolvedSessionId: number | null = null;
    let resolvedTitle = `Phiên #${normalized}`;
    let resolvedRoom = 'Điểm danh qua mã phiên';

    try {
      const loc = await getCurrentLocation();
      if (!loc) {
        setAlertConfig({
          visible: true,
          title: 'Cần quyền truy cập Vị trí (GPS)',
          message:
            'QuickAttend cần quyền định vị GPS để xác thực bạn đang có mặt trong phạm vi lớp học. Vui lòng bật quyền Vị trí trong Cài đặt hệ thống.',
          type: 'warning',
          confirmText: 'Mở Cài đặt',
          cancelText: 'Để sau',
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            void Linking.openSettings();
          },
        });
        setScanned(false);
        return;
      }

      capturedLoc = loc;
      const device = deviceInfo ?? (await getHardwareDeviceIdentifier());
      setDeviceInfo(device);
      const clientTimestamp = new Date().toISOString();
      const displayTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      if (!token) {
        setAlertConfig({
          visible: true,
          title: 'Cần đăng nhập Sinh viên',
          message: 'Vui lòng đăng nhập tài khoản Sinh viên trước khi quét mã điểm danh.',
          type: 'warning',
          confirmText: 'Đăng nhập',
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            router.replace('/(auth)/login');
          },
        });
        setScanned(false);
        return;
      }

      if (!isOnline) {
        await enqueueRealtimeOfflineCheckIn({
          sessionId: parsedNumeric,
          courseTitle: resolvedTitle,
          roomName: resolvedRoom,
          deviceUuid: device.deviceUuid,
          latitude: loc.latitude,
          longitude: loc.longitude,
          isMocked: loc.isMocked,
          accuracy: loc.accuracy ?? undefined,
          clientTimestamp,
          displayTime,
        });
        await refreshPendingCount();
        track('guest_checkin_queued', { mode: 'live' });
        setManualCodeModalVisible(false);
        setAlertConfig({
          visible: true,
          title: 'Đã lưu tạm ngoại tuyến',
          message:
            'Thiết bị đang không có mạng. Bản ghi điểm danh đã được lưu cục bộ và sẽ tự động đồng bộ lên máy chủ khi có mạng trở lại.',
          type: 'warning',
          confirmText: 'Về trang chủ',
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            router.back();
          },
        });
        return;
      }

      // Resolve 6-digit sessionCode to database session.id before submitting check-in
      const activeByCode = await sessionsApi.getActiveForGuest(token, normalized);
      let matched: GuestActiveSessionDTO | null = activeByCode.sessions[0] ?? null;
      if (!matched) {
        const allActive = await sessionsApi.getActiveForGuest(token);
        matched =
          allActive.sessions.find(
            (s) => s.sessionCode === normalized || s.id === parsedNumeric
          ) ?? null;
      }

      if (!matched) {
        setScanned(false);
        setAlertConfig({
          visible: true,
          title: 'Không tìm thấy phiên đang mở',
          message: `Không có phiên điểm danh nào đang hoạt động với mã "${normalized}". Vui lòng kiểm tra lại mã phiên trên màn hình giảng viên.`,
          type: 'warning',
        });
        return;
      }

      resolvedSessionId = matched.id;
      resolvedTitle = matched.title;
      resolvedRoom = matched.roomName;

      const result = await attendanceApi.checkIn(token, {
        sessionId: matched.id,
        deviceUuid: device.deviceUuid,
        latitude: loc.latitude,
        longitude: loc.longitude,
        isMocked: loc.isMocked,
        accuracy: loc.accuracy ?? undefined,
        isOfflineSync: false,
        clientTimestamp,
      });

      track('guest_checkin_completed', { mode: 'live' });
      setManualCodeModalVisible(false);

      if (result.record.status === 'VALID' || result.record.status === 'FLAGGED') {
        const flaggedSuffix =
          result.record.status === 'FLAGGED'
            ? ' (Tín hiệu GPS yếu — đã ghi nhận ở trạng thái cần đối soát).'
            : '.';
        setAlertConfig({
          visible: true,
          title: 'Điểm danh thành công!',
          message: `Đã ghi nhận có mặt tại ${result.session.title} (${result.session.roomName})${flaggedSuffix}`,
          type: 'success',
          confirmText: 'Hoàn tất',
          onConfirm: () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            router.back();
          },
        });
      } else {
        setScanned(false);
        setAlertConfig({
          visible: true,
          title: 'Điểm danh không hợp lệ',
          message: result.geofence.reason || 'Không thể xác thực điểm danh cho mã phiên này.',
          type: 'danger',
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.isNetworkError && capturedLoc) {
        const device = deviceInfo ?? (await getHardwareDeviceIdentifier());
        await enqueueRealtimeOfflineCheckIn({
          sessionId: resolvedSessionId ?? parsedNumeric,
          courseTitle: resolvedTitle,
          roomName: resolvedRoom,
          deviceUuid: device.deviceUuid,
          latitude: capturedLoc.latitude,
          longitude: capturedLoc.longitude,
          isMocked: capturedLoc.isMocked,
          accuracy: capturedLoc.accuracy ?? undefined,
          clientTimestamp: new Date().toISOString(),
          displayTime: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        await refreshPendingCount();
        track('guest_checkin_queued', { mode: 'live' });
        setManualCodeModalVisible(false);
        setAlertConfig({
          visible: true,
          title: 'Đã lưu tạm ngoại tuyến',
          message: 'Mất kết nối mạng. Dữ liệu điểm danh kèm tọa độ GPS đã được lưu và sẽ tự động gửi lại khi có mạng.',
          type: 'warning',
        });
      } else {
        track('guest_checkin_dropped', { mode: 'live', result: 'failed' });
        setScanned(false);
        const msg = err instanceof Error ? err.message : 'Điểm danh thất bại.';
        setAlertConfig({
          visible: true,
          title: 'Lỗi điểm danh',
          message: msg,
          type: 'danger',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBarcodeScanned = (event: BarcodeScanningResult) => {
    if (scanned || isSubmitting) return;
    setScanned(true);
    void submitSessionCheckIn(event.data);
  };

  // Animated laser beam translation
  const laserAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const scanAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    scanAnimation.start();

    return () => {
      scanAnimation.stop();
    };
  }, [laserAnim]);

  const translateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 190],
  });

  return (
    <SafeAreaView
      style={styles['scanner-screen__container_01']}
      data-component="QRScannerScreen"
      testID="qr-scanner-screen"
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header Bar */}
      <View style={styles['scanner-header__container_01']}>
        <TouchableOpacity
          style={styles['scanner-header__button_01']}
          onPress={() => router.back()}
          activeOpacity={0.7}
          testID="btn-back"
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>

        <Text style={styles['scanner-header__title_01']}>Quét mã QR</Text>

        <TouchableOpacity
          style={styles['scanner-header__button_02']}
          onPress={() => setTorchEnabled((prev) => !prev)}
          activeOpacity={0.7}
          testID="btn-flash"
        >
          <Ionicons
            name={torchEnabled ? 'flash' : 'flash-outline'}
            size={22}
            color={torchEnabled ? '#EAB308' : COLORS.textDark}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles['scanner-scroll__container_01']}
        showsVerticalScrollIndicator={false}
      >
        {/* Course Info Card */}
        <View style={styles['scanner-info__card_01']}>
          <Text style={styles['scanner-info__title_01']}>
            Quét QR hoặc nhập mã phiên 6 số
          </Text>
          <Text style={styles['scanner-info__subtitle_01']}>
            {user ? `${user.fullName} • ${user.email}` : 'Xác thực GPS & Hardware UUID tự động'}
          </Text>
        </View>

        {/* Viewfinder Card */}
        <View style={styles['scanner-viewfinder__card_01']}>
          <View style={styles['scanner-viewfinder__box_01']}>
            {/* Corner Brackets */}
            <View style={[styles['scanner-viewfinder__corner_01'], styles.cornerTopLeft]} />
            <View style={[styles['scanner-viewfinder__corner_01'], styles.cornerTopRight]} />
            <View style={[styles['scanner-viewfinder__corner_01'], styles.cornerBottomLeft]} />
            <View style={[styles['scanner-viewfinder__corner_01'], styles.cornerBottomRight]} />

            {/* Camera Viewfinder or Permission Denied Fallback */}
            <View style={styles['scanner-viewfinder__qr_box_01']}>
              {cameraPermission?.granted ? (
                <CameraView
                  style={{ width: '100%', height: '100%', borderRadius: 16 }}
                  facing="back"
                  enableTorch={torchEnabled}
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
                />
              ) : cameraPermission && !cameraPermission.granted ? (
                <View style={{ alignItems: 'center', padding: 8, gap: 8 }}>
                  <Ionicons name="camera-outline" size={32} color={COLORS.textMuted} />
                  <Text
                    style={{
                      fontFamily: FONTS.medium,
                      fontSize: 12,
                      color: COLORS.textMuted,
                      textAlign: 'center',
                    }}
                  >
                    Cần quyền Camera để quét mã QR phiên điểm danh
                  </Text>
                  <TouchableOpacity
                    style={{
                      backgroundColor: COLORS.cardDark,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: RADIUS.full,
                    }}
                    onPress={() => {
                      if (cameraPermission.canAskAgain) {
                        void requestCameraPermission();
                      } else {
                        void Linking.openSettings();
                      }
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.semiBold, fontSize: 12, color: '#FFFFFF' }}>
                      {cameraPermission.canAskAgain ? 'Cấp quyền Camera' : 'Mở Cài đặt'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <MockQRCodeGraphic />
              )}
            </View>

            {/* Scanning Laser Beam */}
            <Animated.View
              style={[
                styles['scanner-viewfinder__laser_01'],
                { transform: [{ translateY }] },
              ]}
            >
              <View style={styles['scanner-viewfinder__laser_core_01']} />
              <View style={styles['scanner-viewfinder__laser_glow_01']} />
            </Animated.View>
          </View>

          {/* Indicator Dot */}
          <View style={styles['scanner-viewfinder__dot_01']} />
        </View>

        {/* Automatic Verification Card */}
        <View style={styles['scanner-verify__card_01']}>
          <Text style={styles['scanner-verify__title_01']}>Xác thực tự động</Text>
          <View style={styles['scanner-verify__divider_01']} />

          {/* Verification Item 1: GPS */}
          <View style={styles['scanner-verify__row_01']}>
            <View style={styles['scanner-verify__badge_01']}>
              <Ionicons name="location-outline" size={20} color={COLORS.primaryGreen} />
            </View>
            <View style={styles['scanner-verify__content_01']}>
              <Text style={styles['scanner-verify__item_title_01']}>Định vị GPS</Text>
              <Text style={styles['scanner-verify__item_desc_01']}>
                {liveCoords
                  ? `Đã định vị (sai số ±${Math.round(liveCoords.accuracy ?? 0)}m)`
                  : 'Tự động xác thực bán kính phòng học khi điểm danh'}
              </Text>
            </View>
            <Ionicons name="checkmark-circle" size={24} color="#34D399" />
          </View>

          {/* Verification Item 2: Device */}
          <View style={styles['scanner-verify__row_02']}>
            <View style={styles['scanner-verify__badge_02']}>
              <Ionicons name="phone-portrait-outline" size={20} color={COLORS.primaryGreen} />
            </View>
            <View style={styles['scanner-verify__content_02']}>
              <Text style={styles['scanner-verify__item_title_02']}>Thiết bị hợp lệ</Text>
              <Text style={styles['scanner-verify__item_desc_02']}>
                {deviceInfo
                  ? `${deviceInfo.deviceName} • ${deviceInfo.deviceUuid.slice(0, 8)}•••`
                  : 'Đang đọc Hardware UUID...'}
              </Text>
            </View>
            <Ionicons name="checkmark-circle" size={24} color="#34D399" />
          </View>
        </View>

        {/* Manual Input Action Button */}
        <TouchableOpacity
          style={styles['scanner-action__button_01']}
          activeOpacity={0.85}
          onPress={() => setManualCodeModalVisible(true)}
          testID="btn-manual-code"
        >
          <Ionicons name="keypad-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles['scanner-action__text_01']}>Nhập mã số thủ công</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Manual Code Input Modal */}
      <Modal visible={manualCodeModalVisible} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: '#FFFFFF',
              borderRadius: RADIUS.xxl,
              padding: 22,
              gap: 14,
            }}
          >
            <Text style={{ fontFamily: FONTS.bold, fontSize: 18, color: COLORS.textDark }}>
              Nhập mã phiên điểm danh
            </Text>
            <Text style={{ fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textMuted }}>
              Nhập mã số phiên hiển thị trên màn hình của giảng viên để điểm danh kèm tọa độ GPS.
            </Text>
            <TextInput
              value={manualCode}
              onChangeText={setManualCode}
              placeholder="VD: 892401"
              placeholderTextColor={COLORS.textSubtle}
              keyboardType="number-pad"
              maxLength={10}
              style={{
                borderWidth: 1,
                borderColor: '#CBD5E1',
                borderRadius: RADIUS.md,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontFamily: FONTS.bold,
                fontSize: 18,
                color: COLORS.textDark,
                letterSpacing: 2,
                textAlign: 'center',
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: '#F1F5F9',
                  borderRadius: RADIUS.full,
                  paddingVertical: 13,
                  alignItems: 'center',
                }}
                onPress={() => setManualCodeModalVisible(false)}
                disabled={isSubmitting}
              >
                <Text style={{ fontFamily: FONTS.semiBold, fontSize: 14, color: '#475569' }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: COLORS.cardDark,
                  borderRadius: RADIUS.full,
                  paddingVertical: 13,
                  alignItems: 'center',
                }}
                onPress={() => void submitSessionCheckIn(manualCode)}
                disabled={isSubmitting || !manualCode.trim()}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ fontFamily: FONTS.bold, fontSize: 14, color: '#FFFFFF' }}>
                    Điểm danh
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Permission & Check-in Result Alert Modal */}
      <CustomAlertModal
        visible={alertConfig.visible}
        type={alertConfig.type}
        title={alertConfig.title}
        message={alertConfig.message}
        confirmText={alertConfig.confirmText ?? 'Đóng'}
        cancelText={alertConfig.cancelText}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        onConfirm={alertConfig.onConfirm}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  'scanner-screen__container_01': {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  'scanner-header__container_01': {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  'scanner-header__button_01': {
    padding: 6,
  },
  'scanner-header__title_01': {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.textDark,
  },
  'scanner-header__button_02': {
    padding: 6,
  },
  'scanner-scroll__container_01': {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  /* Info Card */
  'scanner-info__card_01': {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  'scanner-info__title_01': {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
    marginBottom: 4,
  },
  'scanner-info__subtitle_01': {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  /* Viewfinder Card */
  'scanner-viewfinder__card_01': {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  'scanner-viewfinder__box_01': {
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  'scanner-viewfinder__corner_01': {
    position: 'absolute',
    width: 38,
    height: 38,
    borderColor: '#059669',
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 18,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 18,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 18,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 18,
  },
  'scanner-viewfinder__qr_box_01': {
    width: 170,
    height: 170,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  'scanner-viewfinder__laser_01': {
    position: 'absolute',
    left: 10,
    right: 10,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  'scanner-viewfinder__laser_core_01': {
    width: '100%',
    height: 2.5,
    backgroundColor: '#10B981',
    borderRadius: 2,
  },
  'scanner-viewfinder__laser_glow_01': {
    position: 'absolute',
    width: '100%',
    height: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderRadius: 6,
  },
  'scanner-viewfinder__dot_01': {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
    marginTop: 18,
  },
  /* Mock QR Graphic */
  qr__container_01: {
    width: 130,
    height: 130,
    position: 'relative',
  },
  qr__finder_01: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderWidth: 6,
    borderColor: '#0F172A',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qr__finder_inner_01: {
    width: 18,
    height: 18,
    backgroundColor: '#0F172A',
    borderRadius: 3,
  },
  qr__data_block_01: {
    position: 'absolute',
    top: 56,
    left: 6,
    width: 16,
    height: 16,
    backgroundColor: '#0F172A',
    borderRadius: 2,
  },
  qr__data_block_02: {
    position: 'absolute',
    top: 56,
    left: 32,
    width: 42,
    height: 16,
    backgroundColor: '#0F172A',
    borderRadius: 2,
  },
  qr__data_block_03: {
    position: 'absolute',
    top: 56,
    right: 6,
    width: 42,
    height: 16,
    backgroundColor: '#0F172A',
    borderRadius: 2,
  },
  qr__data_block_04: {
    position: 'absolute',
    top: 82,
    left: 56,
    width: 18,
    height: 18,
    backgroundColor: '#0F172A',
    borderRadius: 3,
  },
  qr__data_block_05: {
    position: 'absolute',
    top: 82,
    right: 8,
    width: 16,
    height: 38,
    backgroundColor: '#0F172A',
    borderRadius: 3,
  },
  qr__data_block_06: {
    position: 'absolute',
    bottom: 4,
    right: 32,
    width: 24,
    height: 24,
    backgroundColor: '#0F172A',
    borderRadius: 3,
  },
  qr__data_block_07: {
    position: 'absolute',
    bottom: 30,
    right: 6,
    width: 16,
    height: 16,
    backgroundColor: '#0F172A',
    borderRadius: 2,
  },
  /* Verification Card */
  'scanner-verify__card_01': {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  'scanner-verify__title_01': {
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.textDark,
    marginBottom: 12,
  },
  'scanner-verify__divider_01': {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 12,
  },
  'scanner-verify__row_01': {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  'scanner-verify__row_02': {
    flexDirection: 'row',
    alignItems: 'center',
  },
  'scanner-verify__badge_01': {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  'scanner-verify__badge_02': {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  'scanner-verify__content_01': {
    flex: 1,
  },
  'scanner-verify__content_02': {
    flex: 1,
  },
  'scanner-verify__item_title_01': {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: COLORS.textDark,
    marginBottom: 2,
  },
  'scanner-verify__item_title_02': {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
    color: COLORS.textDark,
    marginBottom: 2,
  },
  'scanner-verify__item_desc_01': {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  'scanner-verify__item_desc_02': {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  /* Manual Action Button */
  'scanner-action__button_01': {
    backgroundColor: '#111827',
    borderRadius: RADIUS.full,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  'scanner-action__text_01': {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    color: '#FFFFFF',
  },
});
