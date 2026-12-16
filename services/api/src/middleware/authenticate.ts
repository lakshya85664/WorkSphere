
import type {
  Request,
  Response,
  NextFunction
} from "express";

import {
  verifyAccessToken
} from "../utils/tokens";

export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required"
    });
    return;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Access token is missing"
    });
    return;
  }

  try {
    const decoded = verifyAccessToken(token);

    req.auth = {
      userId: decoded.sub,
      email: decoded.email
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token"
    });
  }
};
