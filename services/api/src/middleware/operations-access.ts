import { timingSafeEqual } from "node:crypto";

import type {
  Request,
  Response,
  NextFunction,
} from "express";

export function requireOperationsAccess(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const expectedToken = process.env.OPERATIONS_TOKEN;

  if (!expectedToken || expectedToken.length < 32) {
    res.status(404).json({
      success: false,
      message: "Endpoint not available.",
    });

    return;
  }

  const authorization = req.get("authorization") || "";

  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  const expected = Buffer.from(expectedToken);
  const supplied = Buffer.from(suppliedToken);

  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  ) {
    res.status(401).json({
      success: false,
      message: "Operations authorization required.",
    });

    return;
  }

  next();
}