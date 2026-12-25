import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { AuthUserProfile } from "../services/realtimeApi";

const AUTH_TOKEN_KEY = "quickattend_auth_token_v1";
const AUTH_META_KEY = "@quickattend:auth_session_meta_v1";

interface PersistedSessionMeta {
  userRole: "ROLE_HOST" | "ROLE_GUEST" | null;
  user: AuthUserProfile | null;
  activeSessionId: number | null;
  activeSessionEndsAt?: string | null;
}

async function saveToken(token: string | null): Promise<void> {
  if (Platform.OS !== "web") {
    let saved = false;
    try {
      if (token) {
        await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
      } else {
        await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
      }
      saved = true;
    } catch {
      // Fall back to AsyncStorage if SecureStore is unavailable.
    }
    // Do not let an old fallback token reappear after logout.
    if (saved) return AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  }

  if (token) {
    await AsyncStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

async function readToken(): Promise<string | null> {
  try {
    if (Platform.OS !== "web") {
      const value = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
      if (value) return value;
    }
  } catch {
    // Fall back to AsyncStorage
  }

  try {
    return await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function saveMeta(meta: PersistedSessionMeta): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTH_META_KEY, JSON.stringify(meta));
  } catch {
    // Non-fatal persistence warning
  }
}

async function readMeta(): Promise<PersistedSessionMeta | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedSessionMeta;
  } catch {
    return null;
  }
}

export interface SessionState {
  token: string | null;
  userRole: "ROLE_HOST" | "ROLE_GUEST" | null;
  user: AuthUserProfile | null;
  activeSessionId: number | null;
  activeSessionEndsAt: string | null;
  isHydrated: boolean;
  setAuth: (token: string, role: "ROLE_HOST" | "ROLE_GUEST") => void;
  setAuthSession: (token: string, user: AuthUserProfile) => Promise<void>;
  hydrateSession: () => Promise<{
    token: string | null;
    userRole: "ROLE_HOST" | "ROLE_GUEST" | null;
    activeSessionId: number | null;
    activeSessionEndsAt: string | null;
  }>;
  logout: () => void;
  clearSession: () => Promise<void>;
  setActiveSession: (id: number | null, endsAt?: string | null) => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  token: null,
  userRole: null,
  user: null,
  activeSessionId: null,
  activeSessionEndsAt: null,
  isHydrated: false,

  setAuth: (token, userRole) => {
    set({ token, userRole });
    void saveToken(token);
    void saveMeta({
      userRole,
      user: get().user,
      activeSessionId: get().activeSessionId,
      activeSessionEndsAt: get().activeSessionEndsAt,
    });
  },

  setAuthSession: async (token, user) => {
    const normalizedRole: "ROLE_HOST" | "ROLE_GUEST" =
      user.role === "ROLE_GUEST" ? "ROLE_GUEST" : "ROLE_HOST";
    set({
      token,
      userRole: normalizedRole,
      user,
      isHydrated: true,
    });
    await Promise.all([
      saveToken(token),
      saveMeta({
        userRole: normalizedRole,
        user,
        activeSessionId: get().activeSessionId,
        activeSessionEndsAt: get().activeSessionEndsAt,
      }),
    ]);
  },

  hydrateSession: async () => {
    const [token, meta] = await Promise.all([readToken(), readMeta()]);
    if (!token) {
      set({
        token: null,
        userRole: null,
        user: null,
        activeSessionId: null,
        activeSessionEndsAt: null,
        isHydrated: true,
      });
      return { token: null, userRole: null, activeSessionId: null, activeSessionEndsAt: null };
    }

    const userRole = meta?.userRole ?? null;
    const activeSessionId = meta?.activeSessionId ?? null;
    const activeSessionEndsAt = meta?.activeSessionEndsAt ?? null;
    set({
      token,
      userRole,
      user: meta?.user ?? null,
      activeSessionId,
      activeSessionEndsAt,
      isHydrated: true,
    });
    return { token, userRole, activeSessionId, activeSessionEndsAt };
  },

  logout: () => {
    set({ token: null, userRole: null, user: null, activeSessionId: null, activeSessionEndsAt: null });
    void saveToken(null);
    void AsyncStorage.removeItem(AUTH_META_KEY);
  },

  clearSession: async () => {
    set({ token: null, userRole: null, user: null, activeSessionId: null, activeSessionEndsAt: null });
    await Promise.all([saveToken(null), AsyncStorage.removeItem(AUTH_META_KEY)]);
  },

  setActiveSession: (activeSessionId, endsAt) => {
    const previous = get();
    const sameSession = activeSessionId === previous.activeSessionId;
    const previousEnd = sameSession ? previous.activeSessionEndsAt : null;
    const nextEndsAt = endsAt === undefined ? previousEnd : endsAt;
    const activeSessionEndsAt = activeSessionId ? nextEndsAt : null;
    set({ activeSessionId, activeSessionEndsAt });
    const { userRole, user } = get();
    void saveMeta({ userRole, user, activeSessionId, activeSessionEndsAt });
  },
}));
