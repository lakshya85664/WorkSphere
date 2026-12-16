import { Router } from "express";

import { prisma } from "../config/database";
import { redisConnection } from "../config/redis";

const router = Router();

async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs = 3000
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation,

      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Health check timed out"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "WorkSphere API",
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

router.get("/live", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "alive",
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

router.get("/ready", async (_req, res) => {
  const [database, redis] = await Promise.allSettled([
    withTimeout(prisma.$queryRaw`SELECT 1`),
    withTimeout(redisConnection.ping()),
  ]);

  const databaseReady =
    database.status === "fulfilled";

  const redisReady =
    redis.status === "fulfilled" &&
    redis.value === "PONG";

  const ready = databaseReady && redisReady;

  res.status(ready ? 200 : 503).json({
    success: ready,
    status: ready ? "ready" : "unavailable",

    checks: {
      database: databaseReady
        ? "healthy"
        : "unavailable",

      redis: redisReady
        ? "healthy"
        : "unavailable",
    },

    timestamp: new Date().toISOString(),
  });
});

export default router;