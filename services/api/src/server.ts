
import { createServer } from "node:http";

import app from "./app";
import { env } from "./config/env";
import { prisma } from "./config/database";
import { redisConnection } from "./config/redis";
import { taskEventsQueue } from "./queues/task-events.queue";
import {
  initializeSocketServer,
  closeSocketServer,
} from "./realtime/socket";
import { closeTaskEventsWorker } from "./workers/task-events.worker";

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected successfully.");

    await redisConnection.ping();
    console.log("Redis is ready.");

    const server = createServer(app);

    initializeSocketServer(server);

    server.listen(env.PORT, () => {
      console.log(
        `WorkSphere API running at http://localhost:${env.PORT}`
      );
      console.log(`Environment: ${env.NODE_ENV}`);
      console.log("Socket.IO and task event worker are ready.");
    });

    let shuttingDown = false;

    const shutdown = async (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;

      console.log(`${signal} received. Shutting down WorkSphere...`);

      try {
        await closeTaskEventsWorker();
        await taskEventsQueue.close();
        await closeSocketServer();

        if (redisConnection.status !== "end") {
          await redisConnection.quit();
        }

        await prisma.$disconnect();

        console.log("WorkSphere connections closed.");
        process.exit(0);
      } catch (error) {
        console.error("Error during shutdown:", error);
        process.exit(1);
      }
    };

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start WorkSphere API:", error);

    await prisma.$disconnect().catch(() => undefined);

    if (redisConnection.status !== "end") {
      await redisConnection.quit().catch(() => undefined);
    }

    process.exit(1);
  }
};

void startServer();
