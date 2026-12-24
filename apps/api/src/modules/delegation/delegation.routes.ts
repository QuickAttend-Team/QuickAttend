import { Router, type NextFunction, type Request, type Response } from "express";
import { USER_ROLES } from "@quickattend/contracts";
import { requireAuth, requireRole } from "../../server/authMiddleware.js";
import { parsePositiveIntId } from "../templates/templates.service.js";
import {
  createDelegation,
  listReceivedDelegations,
  listSentDelegations,
  revokeDelegation,
} from "./delegation.service.js";

export const delegationRouter = Router();

// All delegation operations require a verified Lecturer (Host) or Admin JWT
delegationRouter.use(requireAuth, requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN));

/**
 * POST /api/v1/delegations - Delegate an active session or template to another lecturer
 */
delegationRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const delegation = await createDelegation(req.auth!.userId, req.auth!.email, req.body);
    res.status(201).json({
      success: true,
      message: "Bàn giao quyền quản lý ca học thành công.",
      data: delegation,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/delegations/received - List active delegations received by authenticated lecturer
 */
delegationRouter.get("/received", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await listReceivedDelegations(req.auth!.email, req.auth!.userId);
    res.json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/delegations/sent - List delegations created by authenticated lecturer
 */
delegationRouter.get("/sent", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await listSentDelegations(req.auth!.userId);
    res.json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/delegations/:id/revoke - Revoke a delegation
 */
delegationRouter.post("/:id/revoke", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parsePositiveIntId(req.params.id, "delegationId");
    const updated = await revokeDelegation(req.auth!.userId, req.auth!.email, id);
    res.json({
      success: true,
      message: "Đã thu hồi quyền quản lý phiên điểm danh.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});
