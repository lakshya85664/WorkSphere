
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  createComment,
  listComments,
  updateComment,
  deleteComment
} from "../services/comment.service";
import { AuthError } from "../services/auth.service";

const commentSchema = z.object({
  content: z.string().trim().min(1).max(10000)
});

const getContext = (req: Request) => {
  const { organizationId, projectId, taskId, commentId } = req.params;
  const membership = req.membership;

  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof taskId !== "string" ||
    !membership
  ) {
    throw new AuthError("Organization membership required", 403);
  }

  return {
    organizationId,
    projectId,
    taskId,
    commentId,
    membership
  };
};

export const create = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId, taskId, membership } = getContext(req);
    const parsed = commentSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid comment data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const comment = await createComment(
      organizationId,
      projectId,
      taskId,
      membership.id,
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Comment created successfully",
      data: { comment }
    });
  } catch (error) {
    next(error);
  }
};

export const list = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, projectId, taskId } = getContext(req);

    const comments = await listComments(
      organizationId,
      projectId,
      taskId
    );

    res.status(200).json({
      success: true,
      data: { comments }
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId,
      taskId,
      commentId,
      membership
    } = getContext(req);

    if (typeof commentId !== "string") {
      throw new AuthError("Invalid comment ID", 400);
    }

    const parsed = commentSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid comment update data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const comment = await updateComment(
      organizationId,
      projectId,
      taskId,
      commentId,
      membership.id,
      membership.role,
      parsed.data.content
    );

    res.status(200).json({
      success: true,
      message: "Comment updated successfully",
      data: { comment }
    });
  } catch (error) {
    next(error);
  }
};

export const remove = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const {
      organizationId,
      projectId,
      taskId,
      commentId,
      membership
    } = getContext(req);

    if (typeof commentId !== "string") {
      throw new AuthError("Invalid comment ID", 400);
    }

    const result = await deleteComment(
      organizationId,
      projectId,
      taskId,
      commentId,
      membership.id,
      membership.role
    );

    res.status(200).json({
      success: true,
      message: "Comment deleted successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
