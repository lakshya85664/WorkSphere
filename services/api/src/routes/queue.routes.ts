import { Router } from "express";

import { redisConnection } from "../config/redis";

import {
  taskEventsQueue,
} from "../queues/task-events.queue";

import {
  requireOperationsAccess,
} from "../middleware/operations-access";

const router = Router();

router.get(
  "/",
  requireOperationsAccess,
  async (_req, res) => {
    try {
      const [
        redisStatus,
        waiting,
        active,
        failed,
      ] = await Promise.all([
        redisConnection.ping(),
        taskEventsQueue.getWaitingCount(),
        taskEventsQueue.getActiveCount(),
        taskEventsQueue.getFailedCount(),
      ]);

      res.json({
        success: true,

        data: {
          redis:
            redisStatus === "PONG"
              ? "connected"
              : "unavailable",

          queue: "worksphere-task-events",

          jobs: {
            waiting,
            active,
            failed,
          },
        },
      });
    } catch {
      res.status(503).json({
        success: false,
        message: "Queue service is unavailable.",
      });
    }
  }
);

export default router;