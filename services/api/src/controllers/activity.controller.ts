
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { listOrganizationActivity } from "../services/activity.service";
import { AuthError } from "../services/auth.service";

const filtersSchema = z.object({
  projectId: z.string().optional(),
  entityType: z.string().trim().min(1).max(50).optional(),
  entityId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export const list = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const organizationId = req.params.organizationId;

    if (typeof organizationId !== "string" || !req.membership) {
      throw new AuthError("Organization membership required", 403);
    }

    const parsed = filtersSchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid activity filters",
        errors: parsed.error.flatten()
      });
      return;
    }

    const activities = await listOrganizationActivity(
      organizationId,
      parsed.data
    );

    res.status(200).json({
      success: true,
      data: {
        activities,
        count: activities.length
      }
    });
  } catch (error) {
    next(error);
  }
};
