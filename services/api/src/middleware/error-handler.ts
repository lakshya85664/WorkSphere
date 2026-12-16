
import type { ErrorRequestHandler } from "express";
import { AuthError } from "../services/auth.service";
import { env } from "../config/env";

export const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next
) => {
  if (res.headersSent) {
    return;
  }

  // Handle known authentication errors.
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message
    });
    return;
  }

  // Handle malformed JSON request bodies.
  if (
    error instanceof SyntaxError &&
    "body" in error
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid JSON request body"
    });
    return;
  }

  // Log internal details only in development.
  if (env.NODE_ENV === "development") {
    console.error("API Error:", error);
  }

  res.status(500).json({
    success: false,
    message: "Internal server error"
  });
};
