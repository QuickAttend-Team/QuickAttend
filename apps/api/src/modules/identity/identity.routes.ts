import { Router, type NextFunction, type Request, type Response } from "express";
import { requireAuth } from "../../server/authMiddleware.js";
import { authRateLimiter } from "../../server/rateLimit.js";
import {
  getCurrentUser,
  loginUser,
  registerGuest,
  registerHost,
} from "./identity.service.js";

export const identityRouter = Router();

/**
 * POST /api/v1/auth/register-host - Register a Lecturer (Host) with .edu/.edu.vn email
 */
identityRouter.post(
  "/register-host",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await registerHost(req.body);
    res.status(201).json({
      success: true,
      message: "Đăng ký tài khoản Giảng viên thành công.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/register-guest - Register a Student (Guest) with Hardware UUID binding
 */
identityRouter.post(
  "/register-guest",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await registerGuest(req.body);
    res.status(201).json({
      success: true,
      message: "Đăng ký tài khoản Sinh viên & liên kết thiết bị thành công.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login - Authenticate Host or Guest and issue JWT token
 */
identityRouter.post(
  "/login",
  authRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginUser(req.body);
    res.json({
      success: true,
      message: "Đăng nhập thành công.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/me - Return authenticated user profile
 */
identityRouter.get("/me", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await getCurrentUser(req.auth!.userId);
    res.json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
});
