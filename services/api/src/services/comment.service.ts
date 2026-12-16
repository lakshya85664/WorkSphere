
import { ActivityAction, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { AuthError } from "./auth.service";

export interface CreateCommentInput {
  content: string;
}

const commentInclude = {
  author: {
    select: {
      id: true,
      role: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  }
} satisfies Prisma.CommentInclude;

const ensureTask = async (
  organizationId: string,
  projectId: string,
  taskId: string
) => {
  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      organizationId,
      projectId,
      project: { status: { not: "ARCHIVED" } }
    },
    select: { id: true, title: true }
  });

  if (!task) throw new AuthError("Task not found", 404);
  return task;
};

const createCommentNotifications = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  taskId: string,
  taskTitle: string,
  actorMembershipId: string,
  recipientMembershipIds: Array<string | null | undefined>
) => {
  const uniqueRecipients = [
    ...new Set(
      recipientMembershipIds.filter(
        (membershipId): membershipId is string =>
          Boolean(membershipId) && membershipId !== actorMembershipId
      )
    )
  ];

  for (const recipientMembershipId of uniqueRecipients) {
    await tx.notification.create({
      data: {
        organizationId,
        recipientMembershipId,
        type: "TASK_COMMENTED",
        title: "New comment on your task",
        message: `A new comment was added to "${taskTitle}".`,
        link: `/tasks?taskId=${taskId}`
      }
    });
  }
};

export const createComment = async (
  organizationId: string,
  projectId: string,
  taskId: string,
  actorMembershipId: string,
  input: CreateCommentInput
) => {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        projectId,
        project: { status: { not: "ARCHIVED" } }
      },
      select: {
        id: true,
        title: true,
        createdByMembershipId: true,
        assignedToMembershipId: true
      }
    });

    if (!task) throw new AuthError("Task not found", 404);

    const comment = await tx.comment.create({
      data: {
        organizationId,
        taskId,
        authorMembershipId: actorMembershipId,
        content: input.content
      },
      include: commentInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.COMMENTED,
        entityType: "TASK",
        entityId: taskId,
        description: `Comment added to task "${task.title}"`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "COMMENT_CREATED",
        resourceType: "COMMENT",
        resourceId: comment.id,
        metadata: { taskId }
      }
    });

    await createCommentNotifications(
      tx,
      organizationId,
      taskId,
      task.title,
      actorMembershipId,
      [
        task.createdByMembershipId,
        task.assignedToMembershipId
      ]
    );

    return comment;
  });
};

export const listComments = async (
  organizationId: string,
  projectId: string,
  taskId: string
) => {
  await ensureTask(organizationId, projectId, taskId);

  return prisma.comment.findMany({
    where: { organizationId, taskId },
    include: commentInclude,
    orderBy: { createdAt: "asc" }
  });
};

export const updateComment = async (
  organizationId: string,
  projectId: string,
  taskId: string,
  commentId: string,
  actorMembershipId: string,
  actorRole: string,
  content: string
) => {
  return prisma.$transaction(async (tx) => {
    await ensureTask(organizationId, projectId, taskId);

    const existing = await tx.comment.findFirst({
      where: {
        id: commentId,
        organizationId,
        taskId
      }
    });

    if (!existing) throw new AuthError("Comment not found", 404);

    const canModerate = ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(actorRole);

    if (
      existing.authorMembershipId !== actorMembershipId &&
      !canModerate
    ) {
      throw new AuthError("You cannot edit this comment", 403);
    }

    const updated = await tx.comment.update({
      where: { id: commentId },
      data: { content },
      include: commentInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.UPDATED,
        entityType: "TASK",
        entityId: taskId,
        description: "A task comment was updated"
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "COMMENT_UPDATED",
        resourceType: "COMMENT",
        resourceId: commentId,
        metadata: { taskId }
      }
    });

    return updated;
  });
};

export const deleteComment = async (
  organizationId: string,
  projectId: string,
  taskId: string,
  commentId: string,
  actorMembershipId: string,
  actorRole: string
) => {
  return prisma.$transaction(async (tx) => {
    await ensureTask(organizationId, projectId, taskId);

    const existing = await tx.comment.findFirst({
      where: {
        id: commentId,
        organizationId,
        taskId
      }
    });

    if (!existing) throw new AuthError("Comment not found", 404);

    const canModerate = ["OWNER", "ADMIN", "PROJECT_MANAGER"].includes(actorRole);

    if (
      existing.authorMembershipId !== actorMembershipId &&
      !canModerate
    ) {
      throw new AuthError("You cannot delete this comment", 403);
    }

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "COMMENT_DELETED",
        resourceType: "COMMENT",
        resourceId: commentId,
        metadata: { taskId }
      }
    });

    await tx.comment.delete({
      where: { id: commentId }
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.DELETED,
        entityType: "TASK",
        entityId: taskId,
        description: "A task comment was deleted"
      }
    });

    return { id: commentId, deleted: true };
  });
};
