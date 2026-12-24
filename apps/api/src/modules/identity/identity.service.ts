import {
  USER_ROLES,
  loginSchema,
  registerGuestSchema,
  registerHostSchema,
  type UserRole,
} from "@quickattend/contracts";
import {
  checkDeviceOwnershipConflict,
  verifyDeviceIntegrityAndBinding,
} from "../../lib/deviceBinding.js";
import { DomainError } from "../../lib/errors.js";
import { db, mapDatabaseConstraintError } from "../../server/db.js";
import { hashPassword, verifyPassword } from "../../server/password.js";
import { signSessionToken } from "../../server/session.js";

export interface SanitizedDevice {
  id: number;
  deviceUuid: string;
  deviceName: string | null;
  platform: string;
  isTrusted: boolean;
  boundAt: string;
  lastUsedAt: string;
}

export interface SanitizedUserProfile {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  roles: UserRole[];
  device: SanitizedDevice | null;
  createdAt: string;
}

export interface AuthResponsePayload {
  token: string;
  user: SanitizedUserProfile;
}

/**
 * Resolves the primary role from a user's assigned roles with clear precedence.
 */
export function resolvePrimaryRole(roles: string[]): UserRole {
  if (roles.includes(USER_ROLES.ADMIN)) {
    return USER_ROLES.ADMIN;
  }
  if (roles.includes(USER_ROLES.HOST)) {
    return USER_ROLES.HOST;
  }
  return USER_ROLES.GUEST;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function formatDevice(
  binding:
    | {
        id: number;
        deviceUuid: string;
        deviceName: string | null;
        platform: string;
        isTrusted: boolean;
        boundAt: Date;
        lastUsedAt: Date;
      }
    | null
    | undefined
): SanitizedDevice | null {
  if (!binding) {
    return null;
  }
  return {
    id: binding.id,
    deviceUuid: binding.deviceUuid,
    deviceName: binding.deviceName,
    platform: binding.platform,
    isTrusted: binding.isTrusted,
    boundAt: binding.boundAt.toISOString(),
    lastUsedAt: binding.lastUsedAt.toISOString(),
  };
}

/**
 * US01: Register a lecturer (Host) account using a valid university email (.edu / .edu.vn).
 */
export async function registerHost(input: unknown): Promise<AuthResponsePayload> {
  const parsed = registerHostSchema.parse(input);
  const email = normalizeEmail(parsed.email);

  const existing = await db.user.findUnique({ where: { email }, select: { userId: true } });
  if (existing) {
    throw new DomainError("IDENTITY_CONFLICT", "Địa chỉ email này đã được đăng ký.", 409);
  }

  const passwordHash = await hashPassword(parsed.password);

  try {
    const user = await db.user.create({
      data: {
        fullName: parsed.fullName.trim(),
        email,
        phone: parsed.phone?.trim() || null,
        roles: {
          create: [{ role: USER_ROLES.HOST }],
        },
        account: {
          create: {
            passwordHash,
            status: "ACTIVE",
          },
        },
      },
      include: {
        roles: true,
        deviceBindings: true,
      },
    });

    const role = USER_ROLES.HOST;
    const token = signSessionToken({
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role,
    });

    return {
      token,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role,
        roles: user.roles.map((r) => r.role as UserRole),
        device: null,
        createdAt: user.createdAt.toISOString(),
      },
    };
  } catch (error) {
    mapDatabaseConstraintError(error);
  }
}

/**
 * US02: Register a student (Guest) account bound to a unique physical device UUID.
 */
export async function registerGuest(input: unknown): Promise<AuthResponsePayload> {
  const parsed = registerGuestSchema.parse(input);
  const email = normalizeEmail(parsed.email);
  const deviceUuid = parsed.deviceUuid.trim();

  verifyDeviceIntegrityAndBinding({
    userId: 0,
    incomingDeviceUuid: deviceUuid,
    platform: parsed.platform,
  });

  const [existingUser, existingDevice] = await Promise.all([
    db.user.findUnique({ where: { email }, select: { userId: true } }),
    db.deviceBinding.findUnique({
      where: { deviceUuid },
      select: { userId: true, deviceUuid: true },
    }),
  ]);

  if (existingUser) {
    throw new DomainError("IDENTITY_CONFLICT", "Địa chỉ email này đã được đăng ký.", 409);
  }

  if (existingDevice) {
    checkDeviceOwnershipConflict(
      { boundUserId: existingDevice.userId, deviceUuid: existingDevice.deviceUuid },
      -1
    );
  }

  const passwordHash = await hashPassword(parsed.password);

  try {
    const user = await db.user.create({
      data: {
        fullName: parsed.fullName.trim(),
        email,
        roles: {
          create: [{ role: USER_ROLES.GUEST }],
        },
        account: {
          create: {
            passwordHash,
            status: "ACTIVE",
          },
        },
        deviceBindings: {
          create: {
            deviceUuid,
            deviceName: parsed.deviceName?.trim() || null,
            platform: parsed.platform,
            isTrusted: true,
          },
        },
      },
      include: {
        roles: true,
        deviceBindings: true,
      },
    });

    const role = USER_ROLES.GUEST;
    const boundDevice = user.deviceBindings[0];
    const token = signSessionToken({
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role,
      deviceUuid: boundDevice?.deviceUuid,
    });

    return {
      token,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role,
        roles: user.roles.map((r) => r.role as UserRole),
        device: formatDevice(boundDevice),
        createdAt: user.createdAt.toISOString(),
      },
    };
  } catch (error) {
    mapDatabaseConstraintError(error);
  }
}

/**
 * Login for both Host and Guest accounts.
 * Enforces hardware UUID binding checks for Guest accounts when `deviceUuid` is supplied.
 */
export async function loginUser(input: unknown): Promise<AuthResponsePayload> {
  const parsed = loginSchema.parse(input);
  const email = normalizeEmail(parsed.email);

  const user = await db.user.findUnique({
    where: { email },
    include: {
      account: true,
      roles: true,
      deviceBindings: {
        orderBy: { boundAt: "asc" },
      },
    },
  });

  if (!user || !user.account) {
    throw new DomainError("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.", 401);
  }

  if (user.account.status !== "ACTIVE") {
    throw new DomainError("FORBIDDEN", "Tài khoản này hiện đang bị vô hiệu hóa.", 403);
  }

  const isPasswordValid = await verifyPassword(user.account.passwordHash, parsed.password);
  if (!isPasswordValid) {
    throw new DomainError("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.", 401);
  }

  const roles = user.roles.map((r) => r.role as UserRole);
  const role = resolvePrimaryRole(roles);
  let activeBinding = user.deviceBindings[0] ?? null;

  if (role === USER_ROLES.GUEST && parsed.deviceUuid) {
    const incomingDeviceUuid = parsed.deviceUuid.trim();

    verifyDeviceIntegrityAndBinding({
      userId: user.userId,
      incomingDeviceUuid,
      boundDeviceUuid: activeBinding?.deviceUuid,
    });

    const existingDevice = await db.deviceBinding.findUnique({
      where: { deviceUuid: incomingDeviceUuid },
      select: { id: true, userId: true, deviceUuid: true },
    });

    checkDeviceOwnershipConflict(
      existingDevice
        ? { boundUserId: existingDevice.userId, deviceUuid: existingDevice.deviceUuid }
        : null,
      user.userId
    );

    if (!activeBinding) {
      activeBinding = await db.deviceBinding.create({
        data: {
          userId: user.userId,
          deviceUuid: incomingDeviceUuid,
          platform: "ANDROID",
          isTrusted: true,
        },
      });
    } else {
      activeBinding = await db.deviceBinding.update({
        where: { id: activeBinding.id },
        data: { lastUsedAt: new Date() },
      });
    }
  }

  const token = signSessionToken({
    userId: user.userId,
    email: user.email,
    fullName: user.fullName,
    role,
    deviceUuid: activeBinding?.deviceUuid,
  });

  return {
    token,
    user: {
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role,
      roles,
      device: formatDevice(activeBinding),
      createdAt: user.createdAt.toISOString(),
    },
  };
}

/**
 * Fetches the authenticated user's profile for session rehydration (`GET /api/v1/auth/me`).
 */
export async function getCurrentUser(userId: number): Promise<SanitizedUserProfile> {
  const user = await db.user.findUnique({
    where: { userId },
    include: {
      roles: true,
      deviceBindings: {
        orderBy: { boundAt: "asc" },
      },
    },
  });

  if (!user) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy thông tin tài khoản.", 404);
  }

  const roles = user.roles.map((r) => r.role as UserRole);
  const role = resolvePrimaryRole(roles);

  return {
    userId: user.userId,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role,
    roles,
    device: formatDevice(user.deviceBindings[0]),
    createdAt: user.createdAt.toISOString(),
  };
}
