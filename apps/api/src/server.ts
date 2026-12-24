import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { monitorRequest } from "./lib/monitoring.js";
import { env } from "./config/env.js";
import { DomainError } from "./lib/errors.js";
import { identityRouter } from "./modules/identity/identity.routes.js";
import { templatesRouter } from "./modules/templates/templates.routes.js";
import { sessionsRouter } from "./modules/sessions/sessions.routes.js";
import { delegationRouter } from "./modules/delegation/delegation.routes.js";

const app = express();

app.use(monitorRequest);
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/v1/auth", identityRouter);
app.use("/api/v1/templates", templatesRouter);
app.use("/api/v1/sessions", sessionsRouter);
app.use("/api/v1/delegations", delegationRouter);

// Healthcheck
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    service: "@quickattend/api",
    timestamp: new Date().toISOString(),
  });
});

// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Endpoint không tồn tại.",
    },
  });
});

// Global Error Handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Dữ liệu không hợp lệ." } });
    return;
  }
  if (err instanceof DomainError) {
    if (err.code === "OUTSIDE_GEOFENCE") res.locals.monitoringResult = "outside";
    if (err.code === "MOCK_LOCATION_DETECTED") res.locals.monitoringResult = "mocked";
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Dữ liệu đầu vào không hợp lệ.",
        details: {
          issues: err.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
    });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal Server Error";
  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message,
    },
  });
});

if (process.env.NODE_ENV !== "test") {
  app.listen(env.PORT, () => {
    console.log(`[QuickAttend API] Server is running on port ${env.PORT}`);
  });
}

export default app;
