import {
  DELEGATION_STATUS,
  SESSION_STATUS,
  delegateSessionSchema,
  type DelegateSessionInput,
} from "@quickattend/contracts";
import { DomainError } from "../../lib/errors.js";
import { db } from "../../server/db.js";

export interface DelegationResult {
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

export interface DelegationRepository {
  create(params: {
    senderId: number;
    senderEmail: string;
    sessionId?: number;
    templateId?: number;
    receiverEmail: string;
    durationHours: number;
    delegatedUntil: Date;
  }): Promise<DelegationResult>;
  listReceived(receiverEmail: string, receiverId?: number): Promise<DelegationResult[]>;
  listSent(senderId: number): Promise<DelegationResult[]>;
  revoke(senderId: number, senderEmail: string, delegationId: number): Promise<DelegationResult>;
}

function computeDurationHours(createdAt: Date, delegatedUntil: Date): number {
  const diffHours = Math.round((delegatedUntil.getTime() - createdAt.getTime()) / 3_600_000);
  return Math.max(1, diffHours);
}

/**
 * Production PostgreSQL repository backed by Prisma (`SessionDelegation`).
 */
export const prismaDelegationRepository: DelegationRepository = {
  async create(params) {
    const { senderId, senderEmail, sessionId, templateId, receiverEmail, durationHours, delegatedUntil } = params;

    if (sessionId !== undefined) {
      const session = await db.attendanceSession.findUnique({
        where: { id: sessionId },
        select: { id: true, hostId: true, activeHostId: true, status: true },
      });
      if (!session) {
        throw new DomainError("NOT_FOUND", "Không tìm thấy phiên điểm danh cần bàn giao.", 404);
      }
      if (session.hostId !== senderId && session.activeHostId !== senderId) {
        throw new DomainError("FORBIDDEN", "Bạn không có quyền bàn giao phiên điểm danh này.", 403);
      }
      if (session.status !== SESSION_STATUS.ACTIVE) {
        throw new DomainError("SESSION_CLOSED", "Không thể bàn giao phiên điểm danh đã đóng.", 409);
      }
    }

    if (templateId !== undefined) {
      const template = await db.attendanceTemplate.findUnique({
        where: { id: templateId },
        select: { id: true, hostId: true },
      });
      if (!template) {
        throw new DomainError("NOT_FOUND", "Không tìm thấy mẫu ca học cần bàn giao.", 404);
      }
      if (template.hostId !== senderId) {
        throw new DomainError("FORBIDDEN", "Bạn không có quyền bàn giao mẫu ca học này.", 403);
      }
    }

    const receiverUser = await db.user.findUnique({
      where: { email: receiverEmail },
      select: { userId: true },
    });

    const now = new Date();
    const created = await db.sessionDelegation.create({
      data: {
        sessionId: sessionId ?? null,
        templateId: templateId ?? null,
        senderId,
        receiverEmail,
        receiverId: receiverUser?.userId ?? null,
        status: DELEGATION_STATUS.ACCEPTED,
        delegatedUntil,
        respondedAt: now,
      },
      include: {
        sender: { select: { email: true } },
        template: {
          select: { id: true, title: true, roomName: true, radiusMeters: true, durationMinutes: true },
        },
        session: {
          select: { id: true, title: true, roomName: true, sessionCode: true, status: true },
        },
      },
    });

    // If delegating an active session to a registered lecturer, transfer activeHostId immediately
    if (sessionId !== undefined && receiverUser) {
      await db.attendanceSession.update({
        where: { id: sessionId },
        data: { activeHostId: receiverUser.userId },
      });
    }

    return {
      id: created.id,
      sessionId: created.sessionId,
      templateId: created.templateId,
      senderId: created.senderId,
      senderEmail: created.sender.email || senderEmail,
      receiverId: created.receiverId,
      receiverEmail: created.receiverEmail,
      status: created.status,
      durationHours,
      delegatedUntil: created.delegatedUntil.toISOString(),
      createdAt: created.createdAt.toISOString(),
      respondedAt: created.respondedAt ? created.respondedAt.toISOString() : null,
      template: created.template,
      session: created.session,
    };
  },

  async listReceived(receiverEmail, receiverId) {
    const now = new Date();
    const items = await db.sessionDelegation.findMany({
      where: {
        status: DELEGATION_STATUS.ACCEPTED,
        delegatedUntil: { gt: now },
        OR: [
          { receiverEmail },
          ...(receiverId !== undefined ? [{ receiverId }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        sender: { select: { email: true } },
        template: {
          select: { id: true, title: true, roomName: true, radiusMeters: true, durationMinutes: true },
        },
        session: {
          select: { id: true, title: true, roomName: true, sessionCode: true, status: true },
        },
      },
    });

    return items.map((d) => ({
      id: d.id,
      sessionId: d.sessionId,
      templateId: d.templateId,
      senderId: d.senderId,
      senderEmail: d.sender.email,
      receiverId: d.receiverId,
      receiverEmail: d.receiverEmail,
      status: d.status,
      durationHours: computeDurationHours(d.createdAt, d.delegatedUntil),
      delegatedUntil: d.delegatedUntil.toISOString(),
      createdAt: d.createdAt.toISOString(),
      respondedAt: d.respondedAt ? d.respondedAt.toISOString() : null,
      template: d.template,
      session: d.session,
    }));
  },

  async listSent(senderId) {
    const items = await db.sessionDelegation.findMany({
      where: { senderId },
      orderBy: { createdAt: "desc" },
      include: {
        sender: { select: { email: true } },
        template: {
          select: { id: true, title: true, roomName: true, radiusMeters: true, durationMinutes: true },
        },
        session: {
          select: { id: true, title: true, roomName: true, sessionCode: true, status: true },
        },
      },
    });

    const now = Date.now();
    return items.map((d) => {
      const effectiveStatus =
        d.status === DELEGATION_STATUS.ACCEPTED && d.delegatedUntil.getTime() <= now
          ? DELEGATION_STATUS.EXPIRED
          : d.status;

      return {
        id: d.id,
        sessionId: d.sessionId,
        templateId: d.templateId,
        senderId: d.senderId,
        senderEmail: d.sender.email,
        receiverId: d.receiverId,
        receiverEmail: d.receiverEmail,
        status: effectiveStatus,
        durationHours: computeDurationHours(d.createdAt, d.delegatedUntil),
        delegatedUntil: d.delegatedUntil.toISOString(),
        createdAt: d.createdAt.toISOString(),
        respondedAt: d.respondedAt ? d.respondedAt.toISOString() : null,
        template: d.template,
        session: d.session,
      };
    });
  },

  async revoke(senderId, _senderEmail, delegationId) {
    const existing = await db.sessionDelegation.findUnique({
      where: { id: delegationId },
      include: {
        sender: { select: { email: true } },
        session: { select: { id: true, hostId: true } },
      },
    });

    if (!existing) {
      throw new DomainError("NOT_FOUND", "Không tìm thấy thông tin phiên ủy quyền.", 404);
    }
    if (existing.senderId !== senderId) {
      throw new DomainError("FORBIDDEN", "Bạn không có quyền thu hồi phiên ủy quyền này.", 403);
    }

    const updated = await db.sessionDelegation.update({
      where: { id: delegationId },
      data: { status: DELEGATION_STATUS.REVOKED },
      include: {
        sender: { select: { email: true } },
        template: {
          select: { id: true, title: true, roomName: true, radiusMeters: true, durationMinutes: true },
        },
        session: {
          select: { id: true, title: true, roomName: true, sessionCode: true, status: true },
        },
      },
    });

    // Restore original host ownership on the session if this delegation was for a session
    if (existing.sessionId !== null && existing.session) {
      await db.attendanceSession.update({
        where: { id: existing.sessionId },
        data: { activeHostId: existing.session.hostId },
      });
    }

    return {
      id: updated.id,
      sessionId: updated.sessionId,
      templateId: updated.templateId,
      senderId: updated.senderId,
      senderEmail: updated.sender.email,
      receiverId: updated.receiverId,
      receiverEmail: updated.receiverEmail,
      status: updated.status,
      durationHours: computeDurationHours(updated.createdAt, updated.delegatedUntil),
      delegatedUntil: updated.delegatedUntil.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      respondedAt: updated.respondedAt ? updated.respondedAt.toISOString() : null,
      template: updated.template,
      session: updated.session,
    };
  },
};

/**
 * In-memory repository for pure unit tests (no PostgreSQL required on CI).
 */
export function createInMemoryDelegationRepository(): DelegationRepository & { clear: () => void } {
  const store: DelegationResult[] = [];
  let nextId = 1;

  return {
    async create(params) {
      const now = new Date().toISOString();
      const record: DelegationResult = {
        id: nextId++,
        sessionId: params.sessionId ?? null,
        templateId: params.templateId ?? null,
        senderId: params.senderId,
        senderEmail: params.senderEmail,
        receiverId: null,
        receiverEmail: params.receiverEmail,
        status: DELEGATION_STATUS.ACCEPTED,
        durationHours: params.durationHours,
        delegatedUntil: params.delegatedUntil.toISOString(),
        createdAt: now,
        respondedAt: now,
      };
      store.unshift(record);
      return record;
    },

    async listReceived(receiverEmail) {
      const now = new Date().toISOString();
      return store.filter(
        (d) =>
          d.receiverEmail === receiverEmail &&
          d.status === DELEGATION_STATUS.ACCEPTED &&
          d.delegatedUntil > now
      );
    },

    async listSent(senderId) {
      return store.filter((d) => d.senderId === senderId);
    },

    async revoke(senderId, senderEmail, delegationId) {
      const item = store.find((d) => d.id === delegationId);
      if (!item) {
        throw new DomainError("NOT_FOUND", "Không tìm thấy thông tin phiên ủy quyền.", 404);
      }
      if (item.senderId !== senderId && item.senderEmail !== senderEmail) {
        throw new DomainError("FORBIDDEN", "Bạn không có quyền thu hồi phiên ủy quyền này.", 403);
      }
      item.status = DELEGATION_STATUS.REVOKED;
      return item;
    },

    clear() {
      store.length = 0;
      nextId = 1;
    },
  };
}

/**
 * Validates and creates a temporary session or template delegation (US05).
 */
export async function createDelegation(
  senderId: number,
  senderEmail: string,
  input: DelegateSessionInput | unknown,
  repo: DelegationRepository = prismaDelegationRepository
): Promise<DelegationResult> {
  const parsed = delegateSessionSchema.parse(input);
  const normalizedSender = senderEmail.trim().toLowerCase();
  const normalizedReceiver = parsed.receiverEmail.trim().toLowerCase();

  if (!parsed.sessionId && !parsed.templateId) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Vui lòng cung cấp sessionId hoặc templateId để thực hiện ủy quyền.",
      400
    );
  }

  if (normalizedReceiver === normalizedSender) {
    throw new DomainError(
      "DELEGATION_NOT_ALLOWED",
      "Không thể tự ủy quyền ca học cho chính địa chỉ email của mình.",
      400
    );
  }

  const delegatedUntil = new Date(Date.now() + parsed.durationHours * 3_600_000);

  return repo.create({
    senderId,
    senderEmail: normalizedSender,
    sessionId: parsed.sessionId,
    templateId: parsed.templateId,
    receiverEmail: normalizedReceiver,
    durationHours: parsed.durationHours,
    delegatedUntil,
  });
}

/**
 * Lists active, non-expired delegations received by the authenticated lecturer.
 */
export async function listReceivedDelegations(
  receiverEmail: string,
  receiverId?: number,
  repo: DelegationRepository = prismaDelegationRepository
): Promise<DelegationResult[]> {
  return repo.listReceived(receiverEmail.trim().toLowerCase(), receiverId);
}

/**
 * Lists delegations created by the authenticated lecturer.
 */
export async function listSentDelegations(
  senderId: number,
  repo: DelegationRepository = prismaDelegationRepository
): Promise<DelegationResult[]> {
  return repo.listSent(senderId);
}

/**
 * Revokes an existing delegation owned by the authenticated lecturer.
 */
export async function revokeDelegation(
  senderId: number,
  senderEmail: string,
  delegationId: number,
  repo: DelegationRepository = prismaDelegationRepository
): Promise<DelegationResult> {
  return repo.revoke(senderId, senderEmail.trim().toLowerCase(), delegationId);
}
