
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  createMilestone,
  listMilestones,
  updateMilestone,
  completeMilestone
} from "../services/milestone.service";

import { AuthError } from "../services/auth.service";

const createSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
  dueDate: z.string().datetime().nullable().optional()
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  dueDate: z.string().datetime().nullable().optional()
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field must be provided"
});

const getContext = (req: Request) => {
  const organizationId = req.params.organizationId;
  const projectId = req.params.projectId;
  const membership = req.membership;

  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    !membership
  ) {
    throw new AuthError("Organization membership required", 403);
  }

  return { organizationId, projectId, membership };
};

export const create = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId, membership } = getContext(req);
    const parsed = createSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid milestone data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const milestone = await createMilestone(
      organizationId,
      projectId,
      membership.id,
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Milestone created successfully",
      data: { milestone }
    });
  } catch (error) {
    next(error);
  }
};

export const list = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId } = getContext(req);

    const milestones = await listMilestones(
      organizationId,
      projectId
    );

    res.status(200).json({
      success: true,
      data: { milestones }
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId, membership } = getContext(req);
    const milestoneId = req.params.milestoneId;

    if (typeof milestoneId !== "string") {
      throw new AuthError("Invalid milestone ID", 400);
    }

    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid milestone update data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const milestone = await updateMilestone(
      organizationId,
      projectId,
      milestoneId,
      membership.id,
      parsed.data
    );

    res.status(200).json({
      success: true,
      message: "Milestone updated successfully",
      data: { milestone }
    });
  } catch (error) {
    next(error);
  }
};

export const complete = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId, membership } = getContext(req);
    const milestoneId = req.params.milestoneId;

    if (typeof milestoneId !== "string") {
      throw new AuthError("Invalid milestone ID", 400);
    }

    const milestone = await completeMilestone(
      organizationId,
      projectId,
      milestoneId,
      membership.id
    );

    res.status(200).json({
      success: true,
      message: "Milestone completed successfully",
      data: { milestone }
    });
  } catch (error) {
    next(error);
  }
};
