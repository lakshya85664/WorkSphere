import { randomUUID } from "node:crypto";
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { logger } from "../observability/logger";

import {
  httpRequestsTotal,
  httpRequestDuration,
} from "../observability/metrics";

export function observeRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const requestId = randomUUID();
  const startedAt = process.hrtime.bigint();

  res.setHeader("X-Request-ID", requestId);

  res.once("finish", () => {
    const durationSeconds =
      Number(process.hrtime.bigint() - startedAt) / 1e9;

    const labels = {
      method: req.method,
      status: String(res.statusCode),
    };

    httpRequestsTotal.inc(labels);

    httpRequestDuration.observe(
      labels,
      durationSeconds
    );

    const details = {
      requestId,
      method: req.method,
      statusCode: res.statusCode,
      durationMs: Math.round(durationSeconds * 1000),
    };

    if (res.statusCode >= 500) {
      logger.error(details, "HTTP request failed");
    } else if (res.statusCode >= 400) {
      logger.warn(details, "HTTP request rejected");
    } else {
      logger.info(details, "HTTP request completed");
    }
  });

  next();
}