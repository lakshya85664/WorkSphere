
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ProjectStatus } from "@prisma/client";

import {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  archiveProject
} from "../services/project.service";

import { AuthError } from "../services/auth.service";

const projectStatusSchema = z.nativeEnum(ProjectStatus);

const createSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
  status: projectStatusSchema.optional(),
  startDate: z.string().datetime().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional()
}).refine(
  (data) => !data.startDate || !data.dueDate ||
    new Date(data.dueDate) >= new Date(data.startDate),
  { message: "Due date cannot be before start date", path: ["dueDate"] }
);

const updateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  status: projectStatusSchema.optional(),
  startDate: z.string().datetime().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional()
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field must be provided"
});

const getContext = (req: Request) => {
  const organizationId = req.params.organizationId;
  const membership = req.membership;

  if (typeof organizationId !== "string" || !membership) {
    throw new AuthError("Organization membership required", 403);
  }

  return { organizationId, membership };
};

export const create = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const parsed = createSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid project data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const project = await createProject(
      organizationId,
      membership.id,
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Project created successfully",
      data: { project }
    });
  } catch (error) {
    next(error);
  }
};

export const list = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId } = getContext(req);
    const parsedStatus = req.query.status
      ? projectStatusSchema.safeParse(req.query.status)
      : undefined;

    if (parsedStatus && !parsedStatus.success) {
      res.status(400).json({
        success: false,
        message: "Invalid project status"
      });
      return;
    }

    const projects = await listProjects(
      organizationId,
      parsedStatus?.success ? parsedStatus.data : undefined
    );

    res.status(200).json({
      success: true,
      data: { projects }
    });
  } catch (error) {
    next(error);
  }
};

export const getById = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId } = getContext(req);
    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AuthError("Invalid project ID", 400);
    }

    const project = await getProjectById(organizationId, projectId);

    if (!project) {
      throw new AuthError("Project not found", 404);
    }

    res.status(200).json({
      success: true,
      data: { project }
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AuthError("Invalid project ID", 400);
    }

    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid project update data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const project = await updateProject(
      organizationId,
      projectId,
      membership.id,
      parsed.data
    );

    res.status(200).json({
      success: true,
      message: "Project updated successfully",
      data: { project }
    });
  } catch (error) {
    next(error);
  }
};

export const archive = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AuthError("Invalid project ID", 400);
    }

    const project = await archiveProject(
      organizationId,
      projectId,
      membership.id
    );

    res.status(200).json({
      success: true,
      message: "Project archived successfully",
      data: { project }
    });
  } catch (error) {
    next(error);
  }
};
