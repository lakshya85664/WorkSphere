import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { timingSafeEqual } from "node:crypto";

import { env } from "./config/env";

import healthRoutes from "./routes/health.routes";
import authRoutes from "./routes/auth.routes";
import organizationRoutes from "./routes/organization.routes";
import teamRoutes from "./routes/team.routes";
import invitationRoutes from "./routes/invitation.routes";
import projectRoutes from "./routes/project.routes";
import milestoneRoutes from "./routes/milestone.routes";
import taskRoutes from "./routes/task.routes";
import commentRoutes from "./routes/comment.routes";
import activityRoutes from "./routes/activity.routes";
import notificationRoutes from "./routes/notification.routes";
import queueRoutes from "./routes/queue.routes";
import integrationRoutes from "./routes/integration.routes";
import webhookRoutes from "./routes/webhook.routes";
import integrationToolsRoutes from "./routes/integration-tools.routes";
import assistantRoutes from "./routes/assistant.routes";

import swaggerRoutes from "./docs/swagger";
import metricsRoutes from "./observability/metrics.routes";

import { observeRequest } from "./middleware/observability";
import { errorHandler } from "./middleware/error-handler";

const app = express();

app.disable("x-powered-by");

// Request logging and operational metrics
app.use(observeRequest);

// Swagger uses its own scoped security headers
app.use("/api/docs", swaggerRoutes);

// Security headers
app.use(helmet());

// Cross-origin configuration
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);

// Request parsing
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Protected monitoring endpoint
app.use("/metrics", metricsRoutes);

// Protect queue diagnostics
const requireOperationsToken: express.RequestHandler = (
  req,
  res,
  next
) => {
  const expected = process.env.OPERATIONS_TOKEN;

  if (!expected || expected.length < 32) {
    res.status(503).json({
      success: false,
      message: "Operations access is not configured.",
    });
    return;
  }

  const supplied = req.get("Authorization") ?? "";

  const actualBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(`Bearer ${expected}`);

  const authorized =
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer);

  if (!authorized) {
    res.status(401).json({
      success: false,
      message: "Operations authentication required.",
    });
    return;
  }

  next();
};

// API welcome endpoint
app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to WorkSphere API",
    version: "1.0.0",
  });
});

// API routes
app.use("/api/v1/health", healthRoutes);

app.use("/api/v1/auth", authRoutes);

app.use(
  "/api/v1/organizations",
  organizationRoutes
);

app.use("/api/v1", teamRoutes);

app.use(
  "/api/v1/invitations",
  invitationRoutes
);

app.use("/api/v1", projectRoutes);

app.use("/api/v1", milestoneRoutes);

app.use("/api/v1", taskRoutes);

app.use("/api/v1", commentRoutes);

app.use("/api/v1", activityRoutes);

app.use(
  "/api/v1/organizations/:organizationId/notifications",
  notificationRoutes
);

// Protected queue diagnostics
app.use(
  "/api/v1/queue",
  requireOperationsToken,
  queueRoutes
);

app.use(
  "/api/v1/organizations/:organizationId/integrations",
  integrationRoutes
);

app.use(
  "/api/v1/organizations/:organizationId/webhooks",
  webhookRoutes
);

app.use(
  "/api/v1/organizations/:organizationId/integration-tools",
  integrationToolsRoutes
);

app.use(
  "/api/v1/organizations/:organizationId/assistant",
  assistantRoutes
);

// Unknown routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Centralized error handling
app.use(errorHandler);

export default app;