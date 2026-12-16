import { Router } from "express";

import { metricsRegistry } from "./metrics";

import {
  requireOperationsAccess,
} from "../middleware/operations-access";

const router = Router();

router.get(
  "/",
  requireOperationsAccess,
  async (_req, res) => {
    try {
      res.setHeader(
        "Content-Type",
        metricsRegistry.contentType
      );

      res.send(await metricsRegistry.metrics());
    } catch {
      res.status(503).json({
        success: false,
        message: "Metrics temporarily unavailable.",
      });
    }
  }
);

export default router;