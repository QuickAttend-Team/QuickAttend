import { randomUUID } from "node:crypto";

// Set before importing env.ts so tests cannot inherit a developer's DSN or credentials.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
process.env.SENTRY_DSN = "";
process.env.DATABASE_URL = "postgresql://localhost/quickattend_test";
