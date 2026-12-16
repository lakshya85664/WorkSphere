
import IORedis from "ioredis";
import { env } from "./env";

export const redisConnection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

redisConnection.on("connect", () => {
  console.log("Redis connected successfully.");
});

redisConnection.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});
