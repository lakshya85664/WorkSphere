
import {
  createHash,
  randomBytes
} from "node:crypto";

import jwt, {
  type JwtPayload,
  type SignOptions
} from "jsonwebtoken";

import { env } from "../config/env";

export interface AccessTokenUser {
  id: string;
  email: string;
}

export interface VerifiedAccessToken extends JwtPayload {
  sub: string;
  email: string;
}

// Generate a short-lived JWT access token.
export const createAccessToken = (
  user: AccessTokenUser
): string => {
  return jwt.sign(
    { email: user.email },
    env.JWT_ACCESS_SECRET,
    {
      subject: user.id,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"]
    }
  );
};

// Verify and validate an access token.
export const verifyAccessToken = (
  token: string
): VerifiedAccessToken => {
  const decoded = jwt.verify(
    token,
    env.JWT_ACCESS_SECRET
  );

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.email !== "string"
  ) {
    throw new Error("Invalid access token payload");
  }

  return decoded as VerifiedAccessToken;
};

// Generate a cryptographically random opaque refresh token.
export const createRefreshToken = (): string => {
  return randomBytes(64).toString("base64url");
};

// Hash refresh tokens before database storage.
export const hashRefreshToken = (
  token: string
): string => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

// Calculate refresh-session expiry.
export const getRefreshTokenExpiry = (): Date => {
  const expiry = new Date();

  expiry.setDate(
    expiry.getDate() + env.REFRESH_TOKEN_EXPIRES_DAYS
  );

  return expiry;
};
