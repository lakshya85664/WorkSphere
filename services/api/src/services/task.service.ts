import {
  ActivityAction,
  Prisma,
  TaskPriority,
  TaskStatus
} from "@prisma/client";

import { prisma } from "../config/database";
import { enqueueTaskEvent } from "../queues/task-events.queue";
import { AuthError } from "./auth.service";
import { publishWebhookEvent } from "./webhook-delivery.service";

import {
  assertExpectedTaskVersion,
  createTaskVersionCondition,
  createTaskVersionIncrement,
  isConcurrentUpdateError,
  throwTaskConflict
} from "../resilience/task-concurrency";

// ============================================================
// INPUT CONTRACTS
// ============================================================

export interface CreateTaskInput {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  milestoneId?: string | null;
  parentTaskId?: string | null;
  assignedToMembershipId?: string | null;
  dueDate?: string | null;
  position?: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  milestoneId?: string | null;
  assignedToMembershipId?: string | null;
  dueDate?: string | null;
  position?: number;

  // Assessment 15: mandatory client version.
  expectedVersion: number;
}

// ============================================================
// TASK RELATIONSHIPS
// ============================================================

const taskInclude = {
  milestone: {
    select: {
      id: true,
      name: true,
      dueDate: true
    }
  },
  assignedTo: {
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
  },
  createdBy: {
    select: {
      id: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  },
  _count: {
    select: {
      subtasks: true,
      comments: true
    }
  }
} satisfies Prisma.TaskInclude;

// ============================================================
// POST-COMMIT REALTIME EVENTS
// ============================================================

/**
 * Publish a task event after its database transaction commits.
 *
 * Queue failures must not make an already-committed task
 * operation appear to have failed.
 */
const publishTaskRealtimeEvent = async (
  organizationId: string,
  actorMembershipId: string,
  taskId: string,
  eventType:
    | "TASK_CREATED"
    | "TASK_UPDATED"
    | "TASK_DELETED"
): Promise<void> => {
  try {
    await enqueueTaskEvent({
      organizationId,
      actorMembershipId,
      taskId,
      eventType
    });
  } catch (error) {
    console.error(
      "Unable to enqueue task realtime event:",
      error
    );
  }
};

// ============================================================
// POST-COMMIT WEBHOOK EVENTS
// ============================================================

/**
 * Publish task events to subscribed external webhooks.
 *
 * Webhook failures must never make a committed task
 * operation fail.
 */
const publishTaskWebhookEvent = (
  organizationId: string,
  eventType:
    | "TASK_CREATED"
    | "TASK_UPDATED"
    | "TASK_DELETED",
  payload: Record<string, unknown>
): void => {
  void publishWebhookEvent({
    organizationId,
    eventType,
    payload
  }).catch((error) => {
    console.error(
      "Unable to publish task webhook event:",
      error
    );
  });
};

// ============================================================
// PROJECT VALIDATION
// ============================================================

const ensureProjectExists = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  projectId: string
) => {
  const project = await tx.project.findFirst({
    where: {
      id: projectId,
      organizationId
    }
  });

  if (!project) {
    throw new AuthError(
      "Project not found",
      404
    );
  }

  if (project.status === "ARCHIVED") {
    throw new AuthError(
      "Cannot modify tasks of an archived project",
      400
    );
  }

  return project;
};

// ============================================================
// MILESTONE VALIDATION
// ============================================================

const ensureMilestone = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  projectId: string,
  milestoneId?: string | null
) => {
  if (!milestoneId) {
    return;
  }

  const milestone = await tx.milestone.findFirst({
    where: {
      id: milestoneId,
      organizationId,
      projectId
    }
  });

  if (!milestone) {
    throw new AuthError(
      "Milestone not found in this project",
      404
    );
  }

  if (milestone.completedAt) {
    throw new AuthError(
      "Cannot assign a task to a completed milestone",
      400
    );
  }
};

// ============================================================
// ASSIGNEE VALIDATION
// ============================================================

const ensureAssignee = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  membershipId?: string | null
) => {
  if (!membershipId) {
    return;
  }

  const membership = await tx.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
      isActive: true,
      organization: {
        isActive: true
      },
      user: {
        isActive: true
      }
    },
    select: {
      id: true
    }
  });

  if (!membership) {
    throw new AuthError(
      "Assignee is not an active organization member",
      400
    );
  }
};

// ============================================================
// PARENT TASK VALIDATION
// ============================================================

const ensureParentTask = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  projectId: string,
  parentTaskId?: string | null
) => {
  if (!parentTaskId) {
    return;
  }

  const parent = await tx.task.findFirst({
    where: {
      id: parentTaskId,
      organizationId,
      projectId
    },
    select: {
      id: true,
      parentTaskId: true
    }
  });

  if (!parent) {
    throw new AuthError(
      "Parent task not found in this project",
      404
    );
  }

  if (parent.parentTaskId) {
    throw new AuthError(
      "Nested subtasks beyond one level are not supported",
      400
    );
  }
};

// ============================================================
// TASK ASSIGNMENT NOTIFICATIONS
// ============================================================

const createTaskAssignmentNotification = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  recipientMembershipId: string,
  actorMembershipId: string,
  taskId: string,
  taskTitle: string
) => {
  // Do not notify users about their own actions.
  if (recipientMembershipId === actorMembershipId) {
    return;
  }

  await tx.notification.create({
    data: {
      organizationId,
      recipientMembershipId,
      type: "TASK_ASSIGNED",
      title: "New task assigned",
      message: `You have been assigned to "${taskTitle}".`,
      link: `/tasks?taskId=${taskId}`
    }
  });
};

// ============================================================
// CREATE TASK
// ============================================================

export const createTask = async (
  organizationId: string,
  projectId: string,
  actorMembershipId: string,
  input: CreateTaskInput
) => {
  const task = await prisma.$transaction(async (tx) => {
    await ensureProjectExists(
      tx,
      organizationId,
      projectId
    );

    await ensureMilestone(
      tx,
      organizationId,
      projectId,
      input.milestoneId
    );

    await ensureAssignee(
      tx,
      organizationId,
      input.assignedToMembershipId
    );

    await ensureParentTask(
      tx,
      organizationId,
      projectId,
      input.parentTaskId
    );

    const createdTask = await tx.task.create({
      data: {
        organizationId,
        projectId,
        title: input.title,
        description: input.description,
        status: input.status ?? "TODO",
        priority: input.priority ?? "MEDIUM",
        milestoneId: input.milestoneId ?? null,
        parentTaskId: input.parentTaskId ?? null,
        assignedToMembershipId:
          input.assignedToMembershipId ?? null,
        createdByMembershipId: actorMembershipId,
        dueDate: input.dueDate
          ? new Date(input.dueDate)
          : null,
        position: input.position ?? 0,

        // New tasks begin at version 1.
        version: 1,

        ...(input.status === "DONE"
          ? {
              completedAt: new Date()
            }
          : {})
      },
      include: taskInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: input.assignedToMembershipId
          ? ActivityAction.ASSIGNED
          : ActivityAction.CREATED,
        entityType: "TASK",
        entityId: createdTask.id,
        description: `Task "${createdTask.title}" created`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "TASK_CREATED",
        resourceType: "TASK",
        resourceId: createdTask.id
      }
    });

    if (input.assignedToMembershipId) {
      await createTaskAssignmentNotification(
        tx,
        organizationId,
        input.assignedToMembershipId,
        actorMembershipId,
        createdTask.id,
        createdTask.title
      );
    }

    return createdTask;
  });

  await publishTaskRealtimeEvent(
    organizationId,
    actorMembershipId,
    task.id,
    "TASK_CREATED"
  );

  publishTaskWebhookEvent(
    organizationId,
    "TASK_CREATED",
    {
      taskId: task.id,
      projectId,
      title: task.title,
      status: task.status,
      priority: task.priority,
      assignedToMembershipId:
        task.assignedToMembershipId,
      createdByMembershipId: actorMembershipId
    }
  );

  return task;
};

// ============================================================
// LIST TASKS
// ============================================================

export const listTasks = async (
  organizationId: string,
  projectId: string,
  parentTaskId?: string | null
) => {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId
    },
    select: {
      id: true
    }
  });

  if (!project) {
    throw new AuthError(
      "Project not found",
      404
    );
  }

  return prisma.task.findMany({
    where: {
      organizationId,
      projectId,
      parentTaskId: parentTaskId ?? null
    },
    include: {
      ...taskInclude,
      subtasks: {
        include: taskInclude,
        orderBy: [
          {
            position: "asc"
          },
          {
            createdAt: "asc"
          }
        ]
      }
    },
    orderBy: [
      {
        position: "asc"
      },
      {
        createdAt: "desc"
      }
    ]
  });
};

// ============================================================
// GET TASK BY ID
// ============================================================

export const getTaskById = async (
  organizationId: string,
  projectId: string,
  taskId: string
) => {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      organizationId,
      projectId
    },
    include: {
      ...taskInclude,
      subtasks: {
        include: taskInclude,
        orderBy: [
          {
            position: "asc"
          },
          {
            createdAt: "asc"
          }
        ]
      },
      parentTask: {
        select: {
          id: true,
          title: true
        }
      }
    }
  });
};

// ============================================================
// UPDATE TASK WITH OPTIMISTIC CONCURRENCY CONTROL
// ============================================================

/**
 * Assessment 15:
 *
 * 1. Validate the organization and project.
 * 2. Read the current task version.
 * 3. Reject stale client versions.
 * 4. Perform an atomic conditional database update.
 * 5. Increment the version inside the same operation.
 * 6. Commit audit logs and notifications transactionally.
 * 7. Publish external events only after a successful commit.
 */
export const updateTask = async (
  organizationId: string,
  projectId: string,
  taskId: string,
  actorMembershipId: string,
  input: UpdateTaskInput
) => {
  // Enforce version validation for internal callers as well
  // as HTTP requests.
  if (
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion > 2147483647
  ) {
    throw new AuthError(
      "Task version must be a positive integer",
      400
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await ensureProjectExists(
      tx,
      organizationId,
      projectId
    );

    const existing = await tx.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        projectId
      }
    });

    if (!existing) {
      throw new AuthError(
        "Task not found",
        404
      );
    }

    // Reject a stale client snapshot before attempting
    // any database mutation.
    assertExpectedTaskVersion(
      existing,
      input.expectedVersion
    );

    await ensureMilestone(
      tx,
      organizationId,
      projectId,
      input.milestoneId
    );

    await ensureAssignee(
      tx,
      organizationId,
      input.assignedToMembershipId
    );

    // Atomic compare-and-update operation.
    //
    // The update succeeds only when the database record
    // still matches the task, tenant, project and version.
    //
    // If another transaction updates the same task first,
    // Prisma rejects this operation.
    const updatedTask = await tx.task.update({
      where: createTaskVersionCondition(
        taskId,
        organizationId,
        projectId,
        existing.version
      ),
      data: {
        // Increment the version atomically.
        version: createTaskVersionIncrement(),

        ...(input.title !== undefined
          ? {
              title: input.title
            }
          : {}),

        ...(input.description !== undefined
          ? {
              description: input.description
            }
          : {}),

        ...(input.status !== undefined
          ? {
              status: input.status
            }
          : {}),

        ...(input.priority !== undefined
          ? {
              priority: input.priority
            }
          : {}),

        ...(input.milestoneId !== undefined
          ? {
              milestoneId: input.milestoneId
            }
          : {}),

        ...(input.assignedToMembershipId !== undefined
          ? {
              assignedToMembershipId:
                input.assignedToMembershipId
            }
          : {}),

        ...(input.dueDate !== undefined
          ? {
              dueDate: input.dueDate
                ? new Date(input.dueDate)
                : null
            }
          : {}),

        ...(input.position !== undefined
          ? {
              position: input.position
            }
          : {}),

        ...(input.status !== undefined
          ? {
              completedAt:
                input.status === "DONE"
                  ? existing.completedAt ?? new Date()
                  : null
            }
          : {})
      },
      include: taskInclude
    }).catch((error: unknown) => {
      // Translate conditional database update failures
      // into an HTTP 409 Conflict.
      if (isConcurrentUpdateError(error)) {
        return throwTaskConflict();
      }

      // Preserve unrelated database errors.
      throw error;
    });

    // Determine the appropriate activity action.
    const action =
      input.status !== undefined &&
      input.status !== existing.status
        ? ActivityAction.STATUS_CHANGED
        : input.assignedToMembershipId !== undefined &&
            input.assignedToMembershipId !==
              existing.assignedToMembershipId
          ? ActivityAction.ASSIGNED
          : ActivityAction.UPDATED;

    // Activity logging remains in the transaction.
    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action,
        entityType: "TASK",
        entityId: taskId,
        description: `Task "${updatedTask.title}" updated`
      }
    });

    // Audit logging remains in the transaction.
    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "TASK_UPDATED",
        resourceType: "TASK",
        resourceId: taskId
      }
    });

    const assignmentChanged =
      input.assignedToMembershipId !== undefined &&
      input.assignedToMembershipId !==
        existing.assignedToMembershipId;

    if (
      assignmentChanged &&
      input.assignedToMembershipId
    ) {
      await createTaskAssignmentNotification(
        tx,
        organizationId,
        input.assignedToMembershipId,
        actorMembershipId,
        taskId,
        updatedTask.title
      );
    }

    return updatedTask;
  });

  // These events are published only after the database
  // transaction has successfully committed.

  await publishTaskRealtimeEvent(
    organizationId,
    actorMembershipId,
    taskId,
    "TASK_UPDATED"
  );

  publishTaskWebhookEvent(
    organizationId,
    "TASK_UPDATED",
    {
      taskId: updated.id,
      projectId,
      title: updated.title,
      status: updated.status,
      priority: updated.priority,
      assignedToMembershipId:
        updated.assignedToMembershipId,
      updatedByMembershipId: actorMembershipId
    }
  );

  return updated;
};

// ============================================================
// DELETE TASK
// ============================================================

export const deleteTask = async (
  organizationId: string,
  projectId: string,
  taskId: string,
  actorMembershipId: string
) => {
  const deleted = await prisma.$transaction(async (tx) => {
    await ensureProjectExists(
      tx,
      organizationId,
      projectId
    );

    const existing = await tx.task.findFirst({
      where: {
        id: taskId,
        organizationId,
        projectId
      },
      select: {
        id: true,
        title: true,
        parentTaskId: true
      }
    });

    if (!existing) {
      throw new AuthError(
        "Task not found",
        404
      );
    }

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.DELETED,
        entityType: "TASK",
        entityId: taskId,
        description: `Task "${existing.title}" deleted`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "TASK_DELETED",
        resourceType: "TASK",
        resourceId: taskId
      }
    });

    await tx.task.delete({
      where: {
        id: taskId
      }
    });

    return {
      id: taskId,
      deleted: true
    };
  });

  await publishTaskRealtimeEvent(
    organizationId,
    actorMembershipId,
    taskId,
    "TASK_DELETED"
  );

  publishTaskWebhookEvent(
    organizationId,
    "TASK_DELETED",
    {
      taskId,
      projectId,
      deletedByMembershipId: actorMembershipId
    }
  );

  return deleted;
};