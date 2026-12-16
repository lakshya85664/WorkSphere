
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../config/database";
import { AuthError } from "../services/auth.service";
import { OrganizationRole } from "@prisma/client";

export const authorizeOrganization = (
  ...allowedRoles: OrganizationRole[]
) => {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const auth = req.auth;
      const organizationId = req.params.organizationId;

      if (!auth?.userId) {
        throw new AuthError("Authentication required", 401);
      }

      if (
        typeof organizationId !== "string" ||
        organizationId.trim().length === 0
      ) {
        throw new AuthError(
          "A valid organization ID is required",
          400
        );
      }

      const membership = await prisma.membership.findFirst({
        where: {
          userId: auth.userId,
          organizationId,
          isActive: true,
          organization: {
            isActive: true
          }
        },
        select: {
          id: true,
          role: true
        }
      });

      if (!membership) {
        throw new AuthError(
          "You do not belong to this organization",
          403
        );
      }

      if (
        allowedRoles.length > 0 &&
        !allowedRoles.includes(membership.role)
      ) {
        throw new AuthError(
          "You do not have permission to perform this action",
          403
        );
      }

      req.membership = {
        id: membership.id,
        organizationId,
        role: membership.role
      };

      next();
    } catch (error) {
      next(error);
    }
  };
};
