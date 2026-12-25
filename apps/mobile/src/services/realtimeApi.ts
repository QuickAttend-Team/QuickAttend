import type { UserRole } from "@quickattend/contracts";

export const REALTIME_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || "https://quickattend-api.onrender.com/api";

export interface ApiErrorDetails {
  distanceMeters?: number;
  radiusMeters?: number;
  activeSessionId?: number;
  sessionCode?: string;
  title?: string;
  status?: string;
  checkedInAt?: string;
  issues?: { path: string; message: string }[];
  [key: string]: unknown;
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: ApiErrorDetails;
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    options: {
      code?: string;
      status?: number;
      details?: ApiErrorDetails;
      isNetworkError?: boolean;
    } = {}
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = options.code || "UNKNOWN_ERROR";
    this.status = options.status ?? 0;
    this.details = options.details;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export interface BoundDeviceDTO {
  id: number;
  deviceUuid: string;
  deviceName: string | null;
  platform: string;
  isTrusted: boolean;
  boundAt: string;
  lastUsedAt: string;
}

export interface AuthUserProfile {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  roles: UserRole[];
  device: BoundDeviceDTO | null;
  createdAt: string;
}

export interface AuthResponseDTO {
  token: string;
  user: AuthUserProfile;
}

export interface RemoteTemplateDTO {
  id: number;
  hostId: number;
  title: string;
  roomName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  durationMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionDTO {
  id: number;
  templateId: number | null;
  hostId: number;
  activeHostId: number;
  sessionCode: string;
  title: string;
  roomName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  durationMinutes: number;
  status: "ACTIVE" | "CLOSED" | string;
  startedAt: string;
  endedAt: string | null;
  endsAt: string;
  remainingSeconds: number;
  createdAt: string;
}

export interface AttendanceSummaryDTO {
  totalRecords: number;
  validCount: number;
  flaggedCount: number;
  rejectedCount: number;
}

export interface AttendanceRecordDTO {
  id: number;
  sessionId: number;
  guestId: number;
  deviceUuid: string;
  status: "VALID" | "FLAGGED" | "REJECTED" | string;
  distanceMeters: number;
  isOfflineSync: boolean;
  checkedInAt: string;
  guest: {
    userId: number;
    fullName: string;
    email: string;
  };
}

export interface SessionHeartbeatAlertDTO {
  sessionId: number;
  guestId: number;
  guestName: string;
  guestEmail: string;
  batteryLevel: number | null;
  networkState: "ONLINE" | "POOR" | "OFFLINE";
  note: string | null;
  receivedAt: string;
}

export interface SessionAttendancesResponseDTO {
  session: SessionDTO;
  summary: AttendanceSummaryDTO;
  attendances: AttendanceRecordDTO[];
  heartbeats: SessionHeartbeatAlertDTO[];
}

export interface GuestActiveSessionDTO extends SessionDTO {
  hostName: string;
  alreadyCheckedIn: boolean;
  myAttendanceStatus: string | null;
  myCheckedInAt: string | null;
}

export interface CheckInRequestDTO {
  sessionId: number;
  deviceUuid: string;
  latitude: number;
  longitude: number;
  isMocked: boolean;
  accuracy?: number;
  isOfflineSync?: boolean;
  clientTimestamp?: string;
}

export interface CheckInResultDTO {
  record: {
    id: number;
    sessionId: number;
    guestId: number;
    deviceUuid: string;
    status: string;
    distanceMeters: number;
    isOfflineSync: boolean;
    checkedInAt: string;
  };
  session: {
    id: number;
    title: string;
    roomName: string;
    sessionCode: string;
  };
  geofence: {
    isInside: boolean;
    distanceMeters: number;
    radiusMeters: number;
    status: "VALID" | "FLAGGED" | "REJECTED";
    reason?: string;
  };
}

export interface OfflineSyncItemResultDTO {
  sessionId: number;
  clientTimestamp?: string;
  outcome: "SYNCED" | "ALREADY_CHECKED_IN" | "REJECTED" | "FAILED";
  status?: string;
  distanceMeters?: number;
  code?: string;
  message: string;
}

export interface OfflineSyncBatchResultDTO {
  total: number;
  syncedCount: number;
  rejectedCount: number;
  failedCount: number;
  results: OfflineSyncItemResultDTO[];
}

export interface DelegationDTO {
  id: number;
  sessionId: number | null;
  templateId: number | null;
  senderId: number;
  senderEmail: string;
  receiverId: number | null;
  receiverEmail: string;
  status: string;
  durationHours: number;
  delegatedUntil: string;
  createdAt: string;
  respondedAt: string | null;
  template?: {
    id: number;
    title: string;
    roomName: string;
    radiusMeters: number;
    durationMinutes: number;
  } | null;
  session?: {
    id: number;
    title: string;
    roomName: string;
    sessionCode: string;
    status: string;
  } | null;
}

interface Envelope<T> {
  success: boolean;
  message?: string;
  data: T;
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetails;
  };
}

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 25000
): Promise<Envelope<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${REALTIME_API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: Envelope<T> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Envelope<T>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      throw new ApiClientError(
        parsed?.error?.message || `Máy chủ phản hồi lỗi (HTTP ${response.status}).`,
        {
          code: parsed?.error?.code || `HTTP_${response.status}`,
          status: response.status,
          details: parsed?.error?.details,
        }
      );
    }

    if (!parsed) {
      throw new ApiClientError("Phản hồi từ máy chủ không đúng định dạng JSON.", {
        code: "INVALID_RESPONSE",
        status: response.status,
      });
    }

    return parsed;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    const isAbort = error instanceof Error && error.name === "AbortError";
    throw new ApiClientError(
      isAbort
        ? "Hết thời gian chờ kết nối máy chủ. Nếu dùng Render free-tier, vui lòng thử lại sau vài giây."
        : "Không thể kết nối tới máy chủ QuickAttend. Vui lòng kiểm tra Wi-Fi/4G và thử lại.",
      {
        code: isAbort ? "REQUEST_TIMEOUT" : "NETWORK_ERROR",
        status: 0,
        isNetworkError: true,
      }
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const authApi = {
  async login(input: { email: string; password: string; deviceUuid?: string }): Promise<AuthResponseDTO> {
    const res = await requestJson<AuthResponseDTO>("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async registerHost(input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<AuthResponseDTO> {
    const res = await requestJson<AuthResponseDTO>("/v1/auth/register-host", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async registerGuest(input: {
    fullName: string;
    email: string;
    password: string;
    deviceUuid: string;
    deviceName?: string;
    platform: "IOS" | "ANDROID";
  }): Promise<AuthResponseDTO> {
    const res = await requestJson<AuthResponseDTO>("/v1/auth/register-guest", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async me(token: string): Promise<AuthUserProfile> {
    const res = await requestJson<AuthUserProfile>("/v1/auth/me", {}, token);
    return res.data;
  },
};

export const templatesApi = {
  async list(token: string): Promise<RemoteTemplateDTO[]> {
    const res = await requestJson<RemoteTemplateDTO[]>("/v1/templates", {}, token);
    return res.data;
  },

  async create(
    token: string,
    input: {
      title: string;
      roomName: string;
      latitude: number;
      longitude: number;
      radiusMeters: 20 | 50 | 100;
      durationMinutes: number;
    }
  ): Promise<RemoteTemplateDTO> {
    const res = await requestJson<RemoteTemplateDTO>(
      "/v1/templates",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      token
    );
    return res.data;
  },
};

export const sessionsApi = {
  async start(
    token: string,
    input: {
      templateId?: number;
      title?: string;
      roomName?: string;
      latitude?: number;
      longitude?: number;
      radiusMeters?: 20 | 50 | 100;
      durationMinutes?: number;
    }
  ): Promise<SessionDTO> {
    const res = await requestJson<SessionDTO>(
      "/v1/sessions/start",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      token
    );
    return res.data;
  },

  async getActiveForHost(
    token: string
  ): Promise<{ activeSession: SessionDTO | null; summary: AttendanceSummaryDTO | null }> {
    const res = await requestJson<{
      activeSession: SessionDTO | null;
      summary: AttendanceSummaryDTO | null;
    }>("/v1/sessions/active", {}, token);
    return res.data;
  },

  async getActiveForGuest(
    token: string,
    sessionCode?: string
  ): Promise<{ sessions: GuestActiveSessionDTO[] }> {
    const query = sessionCode?.trim()
      ? `?sessionCode=${encodeURIComponent(sessionCode.trim())}`
      : "";
    const res = await requestJson<{ sessions: GuestActiveSessionDTO[] }>(
      `/v1/sessions/active${query}`,
      {},
      token
    );
    return res.data;
  },

  async getAttendances(token: string, sessionId: number): Promise<SessionAttendancesResponseDTO> {
    const res = await requestJson<SessionAttendancesResponseDTO>(
      `/v1/sessions/${sessionId}/attendances`,
      {},
      token
    );
    return res.data;
  },

  async extend(token: string, sessionId: number, extraMinutes = 5): Promise<SessionDTO> {
    const res = await requestJson<SessionDTO>(
      `/v1/sessions/${sessionId}/extend`,
      {
        method: "POST",
        body: JSON.stringify({ extraMinutes }),
      },
      token
    );
    return res.data;
  },

  async close(
    token: string,
    sessionId: number
  ): Promise<{ session: SessionDTO; summary: AttendanceSummaryDTO }> {
    const res = await requestJson<{ session: SessionDTO; summary: AttendanceSummaryDTO }>(
      `/v1/sessions/${sessionId}/close`,
      { method: "POST" },
      token
    );
    return res.data;
  },

  async sendHeartbeat(
    token: string,
    sessionId: number,
    payload: {
      batteryLevel?: number;
      networkState: "ONLINE" | "POOR" | "OFFLINE";
      note?: string;
    }
  ): Promise<SessionHeartbeatAlertDTO> {
    const res = await requestJson<SessionHeartbeatAlertDTO>(
      `/v1/sessions/${sessionId}/heartbeat`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data;
  },
};

export const attendanceApi = {
  async checkIn(token: string, payload: CheckInRequestDTO): Promise<CheckInResultDTO> {
    const res = await requestJson<CheckInResultDTO>(
      "/v1/attendance/check-in",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data;
  },

  async syncOffline(
    token: string,
    records: CheckInRequestDTO[]
  ): Promise<OfflineSyncBatchResultDTO> {
    const res = await requestJson<OfflineSyncBatchResultDTO>(
      "/v1/attendance/sync-offline",
      {
        method: "POST",
        body: JSON.stringify({ records }),
      },
      token
    );
    return res.data;
  },
};

export const delegationsApi = {
  async create(
    token: string,
    input: { sessionId?: number; templateId?: number; receiverEmail: string; durationHours: number }
  ): Promise<DelegationDTO> {
    const res = await requestJson<DelegationDTO>(
      "/v1/delegations",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      token
    );
    return res.data;
  },

  async listReceived(token: string): Promise<DelegationDTO[]> {
    const res = await requestJson<DelegationDTO[]>("/v1/delegations/received", {}, token);
    return res.data;
  },

  async listSent(token: string): Promise<DelegationDTO[]> {
    const res = await requestJson<DelegationDTO[]>("/v1/delegations/sent", {}, token);
    return res.data;
  },

  async revoke(token: string, delegationId: number): Promise<DelegationDTO> {
    const res = await requestJson<DelegationDTO>(
      `/v1/delegations/${delegationId}/revoke`,
      { method: "POST" },
      token
    );
    return res.data;
  },
};
