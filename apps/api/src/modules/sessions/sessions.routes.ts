import { Router, type NextFunction, type Request, type Response } from "express";
import { USER_ROLES } from "@quickattend/contracts";
import { requireAuth, requireRole } from "../../server/authMiddleware.js";
import { parsePositiveIntId } from "../templates/templates.service.js";
import {
  getSessionHeartbeats,
  recordSessionHeartbeat,
} from "../attendance/attendance.service.js";
import {
  closeSession,
  extendSession,
  getActiveSessions,
  getSessionAttendances,
  startSession,
} from "./sessions.service.js";

export const sessionsRouter = Router();

/**
 * POST /api/v1/sessions/start - Start a 1-tap attendance session (Host only)
 */
sessionsRouter.post(
  "/start",
  requireAuth,
  requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await startSession(req.auth!, req.body);
      res.status(201).json({
        success: true,
        message: "Khởi chạy phiên điểm danh thành công.",
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/sessions/active - Retrieve active session(s) for Host recovery or Guest check-in
 */
sessionsRouter.get("/active", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessionCode = typeof req.query.sessionCode === "string" ? req.query.sessionCode : undefined;
    const data = await getActiveSessions(req.auth!, sessionCode);
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/sessions/:id/attendances - Live attendance list & counts (Host only)
 */
sessionsRouter.get(
  "/:id/attendances",
  requireAuth,
  requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveIntId(req.params.id, "sessionId");
      const data = await getSessionAttendances(req.auth!.userId, id);
      res.json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/sessions/:id/extend - Extend active session duration (+5 min default)
 */
sessionsRouter.post(
  "/:id/extend",
  requireAuth,
  requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveIntId(req.params.id, "sessionId");
      const updated = await extendSession(req.auth!.userId, id, req.body);
      res.json({
        success: true,
        message: "Đã gia hạn thời gian phiên điểm danh.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/sessions/:id/heartbeat - Emergency low-battery / poor-network signal from Student
 */
sessionsRouter.post(
  "/:id/heartbeat",
  requireAuth,
  requireRole(USER_ROLES.GUEST),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveIntId(req.params.id, "sessionId");
      const alert = await recordSessionHeartbeat(
        req.auth!.userId,
        req.auth!.fullName,
        req.auth!.email,
        id,
        req.body
      );
      res.status(201).json({
        success: true,
        message: "Đã gửi tín hiệu cảnh báo thiết bị tới Giảng viên.",
        data: alert,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/sessions/:id/heartbeats - Retrieve active student heartbeat alerts (Host only)
 */
sessionsRouter.get(
  "/:id/heartbeats",
  requireAuth,
  requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveIntId(req.params.id, "sessionId");
      // Verify Host permission to inspect this session
      await getSessionAttendances(req.auth!.userId, id);
      res.json({
        success: true,
        data: getSessionHeartbeats(id),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/sessions/:id/close - Close an active attendance session (Host only)
 */
sessionsRouter.post(
  "/:id/close",
  requireAuth,
  requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parsePositiveIntId(req.params.id, "sessionId");
      const data = await closeSession(req.auth!.userId, id);
      res.json({
        success: true,
        message: "Đã đóng phiên điểm danh.",
        data,
      });
    } catch (error) {
      next(error);
    }
  }
);
