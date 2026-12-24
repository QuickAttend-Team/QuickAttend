import { createTemplateSchema, updateTemplateSchema } from "@quickattend/contracts";
import { DomainError } from "../../lib/errors.js";
import { db } from "../../server/db.js";

export interface TemplateDTO {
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

function serializeTemplate(tpl: {
  id: number;
  hostId: number;
  title: string;
  roomName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  durationMinutes: number;
  createdAt: Date;
  updatedAt: Date;
}): TemplateDTO {
  return {
    id: tpl.id,
    hostId: tpl.hostId,
    title: tpl.title,
    roomName: tpl.roomName,
    latitude: tpl.latitude,
    longitude: tpl.longitude,
    radiusMeters: tpl.radiusMeters,
    durationMinutes: tpl.durationMinutes,
    createdAt: tpl.createdAt.toISOString(),
    updatedAt: tpl.updatedAt.toISOString(),
  };
}

export function parsePositiveIntId(raw: unknown, fieldName = "id"): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new DomainError("VALIDATION_ERROR", `Tham số ${fieldName} không hợp lệ.`, 400);
  }
  return num;
}

/**
 * US03: List all attendance templates owned by the authenticated Host.
 */
export async function listHostTemplates(hostId: number): Promise<TemplateDTO[]> {
  const items = await db.attendanceTemplate.findMany({
    where: { hostId },
    orderBy: { updatedAt: "desc" },
  });
  return items.map(serializeTemplate);
}

/**
 * US03: Create a new reusable attendance template.
 */
export async function createHostTemplate(hostId: number, input: unknown): Promise<TemplateDTO> {
  const parsed = createTemplateSchema.parse(input);

  const created = await db.attendanceTemplate.create({
    data: {
      hostId,
      title: parsed.title.trim(),
      roomName: parsed.roomName.trim(),
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      radiusMeters: parsed.radiusMeters,
      durationMinutes: parsed.durationMinutes,
    },
  });

  return serializeTemplate(created);
}

/**
 * US03: Update an existing template owned by the authenticated Host.
 */
export async function updateHostTemplate(
  hostId: number,
  templateId: number,
  input: unknown
): Promise<TemplateDTO> {
  const parsed = updateTemplateSchema.parse(input);

  const existing = await db.attendanceTemplate.findUnique({ where: { id: templateId } });
  if (!existing) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy mẫu điểm danh.", 404);
  }
  if (existing.hostId !== hostId) {
    throw new DomainError("FORBIDDEN", "Bạn không có quyền chỉnh sửa mẫu điểm danh này.", 403);
  }

  const updateData: {
    title?: string;
    roomName?: string;
    latitude?: number;
    longitude?: number;
    radiusMeters?: number;
    durationMinutes?: number;
  } = {};

  if (parsed.title !== undefined) updateData.title = parsed.title.trim();
  if (parsed.roomName !== undefined) updateData.roomName = parsed.roomName.trim();
  if (parsed.latitude !== undefined) updateData.latitude = parsed.latitude;
  if (parsed.longitude !== undefined) updateData.longitude = parsed.longitude;
  if (parsed.radiusMeters !== undefined) updateData.radiusMeters = parsed.radiusMeters;
  if (parsed.durationMinutes !== undefined) updateData.durationMinutes = parsed.durationMinutes;

  if (Object.keys(updateData).length === 0) {
    throw new DomainError("VALIDATION_ERROR", "Vui lòng cung cấp ít nhất một trường cần cập nhật.", 400);
  }

  const updated = await db.attendanceTemplate.update({
    where: { id: templateId },
    data: updateData,
  });

  return serializeTemplate(updated);
}

/**
 * US03: Delete a template owned by the authenticated Host.
 */
export async function deleteHostTemplate(
  hostId: number,
  templateId: number
): Promise<{ deleted: true; id: number }> {
  const existing = await db.attendanceTemplate.findUnique({ where: { id: templateId } });
  if (!existing) {
    throw new DomainError("NOT_FOUND", "Không tìm thấy mẫu điểm danh.", 404);
  }
  if (existing.hostId !== hostId) {
    throw new DomainError("FORBIDDEN", "Bạn không có quyền xóa mẫu điểm danh này.", 403);
  }

  await db.attendanceTemplate.delete({ where: { id: templateId } });
  return { deleted: true, id: templateId };
}
