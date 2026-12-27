import "../src/services/monitoring";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";

export { ErrorBoundary } from "expo-router";

// Prevent native splash screen from auto-hiding until fonts or fallback are ready
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const [fontTimedOut, setFontTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFontTimedOut(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  const isReady = fontsLoaded || Boolean(fontError) || fontTimedOut;

  useEffect(() => {
    if (isReady) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [isReady]);

  if (!isReady) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" }}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#F8FAFC" },
        }}
      >
        <Stack.Screen name="index" options={{ title: "QuickAttend" }} />
        <Stack.Screen name="(auth)/login" options={{ title: "Đăng nhập" }} />
        <Stack.Screen name="(auth)/register" options={{ title: "Đăng ký" }} />
        <Stack.Screen name="(host)/index" options={{ headerShown: false }} />
        <Stack.Screen name="(host)/create-template" options={{ headerShown: false }} />
        <Stack.Screen name="(host)/session" options={{ headerShown: false }} />
        <Stack.Screen name="(guest)/index" options={{ headerShown: false }} />
        <Stack.Screen name="(guest)/scan" options={{ headerShown: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
