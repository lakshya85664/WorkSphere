
import { randomUUID } from "node:crypto";
import { prisma } from "../config/database";
import { env } from "../config/env";
import {
  comparePassword,
  hashPassword
} from "../utils/password";
import {
  createAccessToken,
  createRefreshToken,
  getRefreshTokenExpiry,
  hashRefreshToken
} from "../utils/tokens";

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  platformRole: true,
  isActive: true,
  emailVerified: true,
  createdAt: true
} as const;

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

interface LoginInput {
  email: string;
  password: string;
}

interface AuthResult {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    platformRole: string;
    isActive: boolean;
    emailVerified: Date | null;
    createdAt: Date;
  };
  accessToken: string;
  refreshToken: string;
}

const createSession = async (
  userId: string,
  familyId = randomUUID()
): Promise<string> => {
  const refreshToken = createRefreshToken();

  await prisma.refreshSession.create({
    data: {
      userId,
      familyId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: getRefreshTokenExpiry()
    }
  });

  return refreshToken;
};

const createAuthResult = (
  user: AuthResult["user"],
  refreshToken: string
): AuthResult => ({
  user,
  accessToken: createAccessToken({
    id: user.id,
    email: user.email
  }),
  refreshToken
});

// Register a new user.
export const registerUser = async (
  input: RegisterInput
): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true }
  });

  if (existingUser) {
    throw new AuthError("An account with this email already exists", 409);
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim()
      },
      select: publicUserSelect
    });

    const refreshToken = await createSession(user.id);

    return createAuthResult(user, refreshToken);
  } catch (error) {
    // Handle concurrent registration attempts safely.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new AuthError(
        "An account with this email already exists",
        409
      );
    }

    throw error;
  }
};

// Authenticate an existing user.
export const loginUser = async (
  input: LoginInput
): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      ...publicUserSelect,
      passwordHash: true
    }
  });

  // Use the same response for unknown email and wrong password.
  if (!user) {
    throw new AuthError("Invalid email or password", 401);
  }

  const passwordMatches = await comparePassword(
    input.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw new AuthError("Invalid email or password", 401);
  }

  if (!user.isActive) {
    throw new AuthError("This account is inactive", 403);
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
    select: publicUserSelect
  });

  const refreshToken = await createSession(user.id);

  return createAuthResult(updatedUser, refreshToken);
};

type RotationResult =
  | { status: "success"; result: AuthResult }
  | { status: "invalid" }
  | { status: "reuse" };

// Rotate a refresh token and revoke the previous token.
export const rotateRefreshToken = async (
  rawToken: string
): Promise<AuthResult> => {
  if (!rawToken || rawToken.length > 256) {
    throw new AuthError("Invalid refresh token", 401);
  }

  const tokenHash = hashRefreshToken(rawToken);
  const now = new Date();

  const outcome = await prisma.$transaction(async (tx) => {
    const session = await tx.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: publicUserSelect
        }
      }
    });

    if (!session) {
      return { status: "invalid" } as const;
    }

    if (session.revokedAt) {
      // A previously rotated token was presented again.
      // Revoke every session in this token family.
      await tx.refreshSession.updateMany({
        where: {
          familyId: session.familyId,
          revokedAt: null
        },
        data: { revokedAt: now }
      });

      return { status: "reuse" } as const;
    }

    if (
      session.expiresAt <= now ||
      !session.user.isActive
    ) {
      await tx.refreshSession.updateMany({
        where: {
          familyId: session.familyId,
          revokedAt: null
        },
        data: { revokedAt: now }
      });

      return { status: "invalid" } as const;
    }

    // Claim the old token atomically. This prevents two
    // simultaneous refresh requests from both succeeding.
    const claimed = await tx.refreshSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now }
      },
      data: { revokedAt: now }
    });

    if (claimed.count !== 1) {
      await tx.refreshSession.updateMany({
        where: {
          familyId: session.familyId,
          revokedAt: null
        },
        data: { revokedAt: now }
      });

      return { status: "reuse" } as const;
    }

    const nextRefreshToken = createRefreshToken();

    await tx.refreshSession.create({
      data: {
        userId: session.userId,
        familyId: session.familyId,
        tokenHash: hashRefreshToken(nextRefreshToken),
        expiresAt: getRefreshTokenExpiry()
      }
    });

    return {
      status: "success",
      result: createAuthResult(
        session.user,
        nextRefreshToken
      )
    } as const;
  });

  if (outcome.status === "reuse") {
    throw new AuthError(
      "Refresh token reuse detected. Please log in again.",
      401
    );
  }

  if (outcome.status === "invalid") {
    throw new AuthError("Invalid or expired refresh token", 401);
  }

  return outcome.result;
};

// Revoke a refresh session during logout.
export const revokeRefreshToken = async (
  rawToken: string
): Promise<void> => {
  if (!rawToken || rawToken.length > 256) {
    return;
  }

  await prisma.refreshSession.updateMany({
    where: {
      tokenHash: hashRefreshToken(rawToken),
      revokedAt: null
    },
    data: {
      revokedAt: new Date()
    }
  });
};

// Get a user's current public profile.
export const getCurrentUser = async (
  userId: string
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect
  });

  if (!user || !user.isActive) {
    throw new AuthError("User account not found or inactive", 401);
  }

  return user;
};
