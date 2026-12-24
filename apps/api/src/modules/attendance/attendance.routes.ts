import { Router, type NextFunction, type Request, type Response } from "express";
import { USER_ROLES } from "@quickattend/contracts";
import { requireAuth, requireRole } from "../../server/authMiddleware.js";
import { checkInRateLimiter } from "../../server/rateLimit.js";
import {
  getGuestAttendanceHistory,
  submitCheckIn,
  syncOfflineBatch,
} from "./attendance.service.js";

export const attendanceRouter = Router();

/**
 * POST /api/v1/attendance/check-in - Student 1-tap GPS & Hardware UUID check-in (US07/US08)
 */
attendanceRouter.post(
  "/check-in",
  requireAuth,
  requireRole(USER_ROLES.GUEST),
  checkInRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await submitCheckIn(req.auth!.userId, req.body);
      res.status(201).json({
        success: true,
        message:
          result.geofence.status === "FLAGGED"
            ? "Đã ghi nhận điểm danh (tín hiệu GPS yếu, cần đối soát)."
            : "Điểm danh thành công.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/attendance/sync-offline - Batch sync student offline attendance queue
 */
attendanceRouter.post(
  "/sync-offline",
  requireAuth,
  requireRole(USER_ROLES.GUEST),
  checkInRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await syncOfflineBatch(req.auth!.userId, req.body);
      res.json({
        success: true,
        message: `Đã đồng bộ ${result.syncedCount}/${result.total} bản ghi ngoại tuyến.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/attendance/history - Student's recent attendance history
 */
attendanceRouter.get(
  "/history",
  requireAuth,
  requireRole(USER_ROLES.GUEST),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawLimit = typeof req.query.limit === "string" ? parseInt(req.query.limit, 10) : 20;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 20;
      const items = await getGuestAttendanceHistory(req.auth!.userId, limit);
      res.json({
        success: true,
        data: items,
      });
    } catch (error) {
      next(error);
    }
  }
);
