import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { TaskPriority, TaskStatus } from "@prisma/client";

import {
  createTask,
  listTasks,
  getTaskById,
  updateTask,
  deleteTask
} from "../services/task.service";

import { AuthError } from "../services/auth.service";

const createSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(10000).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  milestoneId: z.string().nullable().optional(),
  parentTaskId: z.string().nullable().optional(),
  assignedToMembershipId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  position: z.number().int().min(0).optional()
});

const updateSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(10000).nullable().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  milestoneId: z.string().nullable().optional(),
  assignedToMembershipId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  position: z.number().int().min(0).optional(),

  // Assessment 15: optimistic concurrency control.
  expectedVersion: z.number().int().min(1).max(2147483647)
}).refine(
  ({ expectedVersion, ...changes }) =>
    Object.keys(changes).length > 0,
  {
    message: "At least one update field must be provided"
  }
);

const getContext = (req: Request) => {
  const { organizationId, projectId } = req.params;
  const membership = req.membership;

  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    !membership
  ) {
    throw new AuthError(
      "Organization membership required",
      403
    );
  }

  return {
    organizationId,
    projectId,
    membership
  };
};

// CREATE TASK

export const create = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId,
      membership
    } = getContext(req);

    const parsed = createSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid task data",
        errors: parsed.error.flatten()
      });

      return;
    }

    const task = await createTask(
      organizationId,
      projectId,
      membership.id,
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: { task }
    });
  } catch (error) {
    next(error);
  }
};

// LIST TASKS

export const list = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId
    } = getContext(req);

    const parentTaskId = req.query.parentTaskId;

    if (
      parentTaskId !== undefined &&
      typeof parentTaskId !== "string"
    ) {
      throw new AuthError(
        "Invalid parent task ID",
        400
      );
    }

    const tasks = await listTasks(
      organizationId,
      projectId,
      typeof parentTaskId === "string"
        ? parentTaskId
        : null
    );

    res.status(200).json({
      success: true,
      data: { tasks }
    });
  } catch (error) {
    next(error);
  }
};

// GET TASK BY ID

export const getById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId
    } = getContext(req);

    const taskId = req.params.taskId;

    if (typeof taskId !== "string") {
      throw new AuthError(
        "Invalid task ID",
        400
      );
    }

    const task = await getTaskById(
      organizationId,
      projectId,
      taskId
    );

    if (!task) {
      throw new AuthError(
        "Task not found",
        404
      );
    }

    res.status(200).json({
      success: true,
      data: { task }
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE TASK WITH OPTIMISTIC CONCURRENCY

export const update = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId,
      membership
    } = getContext(req);

    const taskId = req.params.taskId;

    if (typeof taskId !== "string") {
      throw new AuthError(
        "Invalid task ID",
        400
      );
    }

    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid task update data",
        errors: parsed.error.flatten()
      });

      return;
    }

    const task = await updateTask(
      organizationId,
      projectId,
      taskId,
      membership.id,
      parsed.data
    );

    res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: { task }
    });
  } catch (error) {
    next(error);
  }
};

// DELETE TASK

export const remove = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId,
      membership
    } = getContext(req);

    const taskId = req.params.taskId;

    if (typeof taskId !== "string") {
      throw new AuthError(
        "Invalid task ID",
        400
      );
    }

    const result = await deleteTask(
      organizationId,
      projectId,
      taskId,
      membership.id
    );

    res.status(200).json({
      success: true,
      message: "Task deleted successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};