import { Router, type NextFunction, type Request, type Response } from "express";
import { USER_ROLES } from "@quickattend/contracts";
import { requireAuth, requireRole } from "../../server/authMiddleware.js";
import {
  createHostTemplate,
  deleteHostTemplate,
  listHostTemplates,
  parsePositiveIntId,
  updateHostTemplate,
} from "./templates.service.js";

export const templatesRouter = Router();

templatesRouter.use(requireAuth, requireRole(USER_ROLES.HOST, USER_ROLES.ADMIN));

/**
 * GET /api/v1/templates - List authenticated Host's attendance templates
 */
templatesRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await listHostTemplates(req.auth!.userId);
    res.json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/templates - Create a new attendance template
 */
templatesRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const created = await createHostTemplate(req.auth!.userId, req.body);
    res.status(201).json({
      success: true,
      message: "Tạo mẫu điểm danh thành công.",
      data: created,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/templates/:id - Update an attendance template
 */
templatesRouter.put("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parsePositiveIntId(req.params.id, "templateId");
    const updated = await updateHostTemplate(req.auth!.userId, id, req.body);
    res.json({
      success: true,
      message: "Cập nhật mẫu điểm danh thành công.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/templates/:id - Delete an attendance template
 */
templatesRouter.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parsePositiveIntId(req.params.id, "templateId");
    const result = await deleteHostTemplate(req.auth!.userId, id);
    res.json({
      success: true,
      message: "Đã xóa mẫu điểm danh.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
});
