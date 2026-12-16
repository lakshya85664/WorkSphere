import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $transaction: vi.fn(),
    project: {
      findFirst: vi.fn()
    },
    task: {
      findMany: vi.fn(),
      findFirst: vi.fn()
    }
  }
}));

vi.mock("../../config/database", () => ({
  prisma: prismaMock
}));

vi.mock("../webhook-delivery.service", () => ({
  publishWebhookEvent: vi.fn().mockResolvedValue([])
}));

vi.mock("../../queues/task-events.queue", () => ({
  enqueueTaskEvent: vi.fn().mockResolvedValue(undefined)
}));

import {
  createTask,
  listTasks,
  getTaskById,
  updateTask,
  deleteTask
} from "../task.service";

import {
  TASK_CONFLICT_MESSAGE
} from "../../resilience/task-concurrency";

import {
  enqueueTaskEvent
} from "../../queues/task-events.queue";

import {
  publishWebhookEvent
} from "../webhook-delivery.service";

const ORGANIZATION_ID = "org-1";
const PROJECT_ID = "project-1";
const ACTOR_ID = "membership-owner";
const TASK_ID = "task-1";
const PARENT_ID = "parent-1";
const MILESTONE_ID = "milestone-1";
const ASSIGNEE_ID = "membership-member";

const project = {
  id: PROJECT_ID,
  organizationId: ORGANIZATION_ID,
  status: "ACTIVE"
};

const task = {
  id: TASK_ID,
  organizationId: ORGANIZATION_ID,
  projectId: PROJECT_ID,
  title: "Implement task API",
  description: "Task description",
  status: "TODO",
  priority: "MEDIUM",
  milestoneId: null,
  parentTaskId: null,
  assignedToMembershipId: null,
  createdByMembershipId: ACTOR_ID,
  dueDate: null,
  completedAt: null,
  position: 0,
  version: 1
};

const tx = {
  project: {
    findFirst: vi.fn()
  },
  milestone: {
    findFirst: vi.fn()
  },
  membership: {
    findFirst: vi.fn()
  },
  task: {
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn()
  },
  activityLog: {
    create: vi.fn()
  },
  auditLog: {
    create: vi.fn()
  },
  notification: {
    create: vi.fn()
  }
};

const runTransaction = async (
  callback: (transaction: any) => Promise<any>
) => {
  return callback(tx);
};

describe("Task service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    tx.project.findFirst.mockResolvedValue(project);

    tx.milestone.findFirst.mockResolvedValue({
      id: MILESTONE_ID,
      completedAt: null
    });

    tx.membership.findFirst.mockResolvedValue({
      id: ASSIGNEE_ID
    });

    tx.task.create.mockResolvedValue(task);
    tx.task.findFirst.mockResolvedValue(task);

    tx.task.update.mockResolvedValue({
      ...task,
      version: 2
    });

    tx.task.delete.mockResolvedValue(task);
    tx.activityLog.create.mockResolvedValue({});
    tx.auditLog.create.mockResolvedValue({});
    tx.notification.create.mockResolvedValue({});

    prismaMock.$transaction.mockImplementation(
      runTransaction
    );

    prismaMock.project.findFirst.mockResolvedValue({
      id: PROJECT_ID
    });

    prismaMock.task.findMany.mockResolvedValue([]);
    prismaMock.task.findFirst.mockResolvedValue(task);
  });

  // ==========================================================
  // CREATE TASK
  // ==========================================================

  describe("createTask", () => {
    it("creates a task with default status and priority", async () => {
      const result = await createTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        ACTOR_ID,
        {
          title: "Implement task API"
        }
      );

      expect(result).toEqual(task);
      expect(result.version).toBe(1);

      expect(tx.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            title: "Implement task API",
            status: "TODO",
            priority: "MEDIUM",
            createdByMembershipId: ACTOR_ID,
            parentTaskId: null,
            milestoneId: null,
            assignedToMembershipId: null,
            version: 1
          })
        })
      );

      expect(tx.activityLog.create).toHaveBeenCalled();
      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it("creates a task with an assignee and records assignment activity", async () => {
      await createTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        ACTOR_ID,
        {
          title: "Assigned task",
          assignedToMembershipId: ASSIGNEE_ID
        }
      );

      expect(tx.membership.findFirst).toHaveBeenCalled();

      expect(tx.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: ASSIGNEE_ID,
          type: "TASK_ASSIGNED",
          title: "New task assigned",
          message: expect.stringContaining(
            "Implement task API"
          ),
          link: `/tasks?taskId=${TASK_ID}`
        })
      });

      expect(tx.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "ASSIGNED"
          })
        })
      );
    });

    it("does not notify the actor when they assign a task to themselves", async () => {
      await createTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        ACTOR_ID,
        {
          title: "Self-assigned task",
          assignedToMembershipId: ACTOR_ID
        }
      );

      expect(
        tx.notification.create
      ).not.toHaveBeenCalled();
    });

    it("rejects tasks for a missing project", async () => {
      tx.project.findFirst.mockResolvedValue(null);

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Invalid task"
          }
        )
      ).rejects.toThrow("Project not found");

      expect(tx.task.create).not.toHaveBeenCalled();
    });

    it("rejects tasks in an archived project", async () => {
      tx.project.findFirst.mockResolvedValue({
        ...project,
        status: "ARCHIVED"
      });

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Archived project task"
          }
        )
      ).rejects.toThrow(
        "Cannot modify tasks of an archived project"
      );
    });

    it("rejects a milestone outside the project", async () => {
      tx.milestone.findFirst.mockResolvedValue(null);

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Invalid milestone task",
            milestoneId: MILESTONE_ID
          }
        )
      ).rejects.toThrow(
        "Milestone not found in this project"
      );
    });

    it("rejects assignment to an inactive or invalid member", async () => {
      tx.membership.findFirst.mockResolvedValue(null);

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Invalid assignment",
            assignedToMembershipId: ASSIGNEE_ID
          }
        )
      ).rejects.toThrow(
        "Assignee is not an active organization member"
      );
    });

    it("rejects a parent task from another project or organization", async () => {
      tx.task.findFirst.mockResolvedValue(null);

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Invalid subtask",
            parentTaskId: PARENT_ID
          }
        )
      ).rejects.toThrow(
        "Parent task not found in this project"
      );
    });

    it("rejects nested subtasks beyond one level", async () => {
      tx.task.findFirst.mockResolvedValue({
        id: PARENT_ID,
        parentTaskId: "grandparent-1"
      });

      await expect(
        createTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          ACTOR_ID,
          {
            title: "Nested subtask",
            parentTaskId: PARENT_ID
          }
        )
      ).rejects.toThrow(
        "Nested subtasks beyond one level are not supported"
      );
    });
  });

  // ==========================================================
  // LIST TASKS
  // ==========================================================

  describe("listTasks", () => {
    it("lists top-level tasks and their subtasks", async () => {
      const tasks = [
        {
          ...task,
          subtasks: []
        }
      ];

      prismaMock.task.findMany.mockResolvedValue(tasks);

      const result = await listTasks(
        ORGANIZATION_ID,
        PROJECT_ID
      );

      expect(result).toEqual(tasks);

      expect(prismaMock.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            parentTaskId: null
          }
        })
      );
    });

    it("filters tasks by parent task ID", async () => {
      await listTasks(
        ORGANIZATION_ID,
        PROJECT_ID,
        PARENT_ID
      );

      expect(prismaMock.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            parentTaskId: PARENT_ID
          }
        })
      );
    });

    it("rejects listing tasks for a missing project", async () => {
      prismaMock.project.findFirst.mockResolvedValue(null);

      await expect(
        listTasks(
          ORGANIZATION_ID,
          PROJECT_ID
        )
      ).rejects.toThrow("Project not found");
    });
  });

  // ==========================================================
  // GET TASK BY ID
  // ==========================================================

  describe("getTaskById", () => {
    it("returns a task with its subtasks and parent information", async () => {
      const result = await getTaskById(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID
      );

      expect(result).toEqual(task);

      expect(prismaMock.task.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: TASK_ID,
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID
          }
        })
      );
    });

    it("returns null when the task does not exist in the project", async () => {
      prismaMock.task.findFirst.mockResolvedValue(null);

      const result = await getTaskById(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID
      );

      expect(result).toBeNull();
    });
  });

  // ==========================================================
  // UPDATE TASK
  // ==========================================================

  describe("updateTask", () => {
    it("updates task status and completion timestamp", async () => {
      const result = await updateTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID,
        {
          status: "DONE",
          expectedVersion: 1
        }
      );

      expect(tx.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: TASK_ID,
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            version: 1
          },
          data: expect.objectContaining({
            status: "DONE",
            completedAt: expect.any(Date),
            version: {
              increment: 1
            }
          })
        })
      );

      expect(result.version).toBe(2);
      expect(tx.auditLog.create).toHaveBeenCalled();
    });

    it("clears completedAt when a completed task is reopened", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        status: "DONE",
        completedAt: new Date()
      });

      await updateTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID,
        {
          status: "IN_PROGRESS",
          expectedVersion: 1
        }
      );

      expect(tx.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "IN_PROGRESS",
            completedAt: null,
            version: {
              increment: 1
            }
          })
        })
      );
    });

    it("notifies the new assignee when a task is reassigned", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        assignedToMembershipId: null
      });

      await updateTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID,
        {
          assignedToMembershipId: ASSIGNEE_ID,
          expectedVersion: 1
        }
      );

      expect(tx.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          recipientMembershipId: ASSIGNEE_ID,
          type: "TASK_ASSIGNED"
        })
      });
    });

    it("rejects updating a missing task", async () => {
      tx.task.findFirst.mockResolvedValue(null);

      await expect(
        updateTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID,
          {
            title: "Updated title",
            expectedVersion: 1
          }
        )
      ).rejects.toThrow("Task not found");

      expect(tx.task.update).not.toHaveBeenCalled();
    });

    it("records status changes in the activity log", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        status: "TODO"
      });

      await updateTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID,
        {
          status: "IN_PROGRESS",
          expectedVersion: 1
        }
      );

      expect(tx.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "STATUS_CHANGED",
            entityId: TASK_ID
          })
        })
      );
    });
  });

  // ==========================================================
  // ASSESSMENT 15: OPTIMISTIC CONCURRENCY
  // ==========================================================

  describe("optimistic concurrency control", () => {
    it("rejects stale client versions before writing", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        version: 2
      });

      await expect(
        updateTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID,
          {
            title: "Stale update",
            expectedVersion: 1
          }
        )
      ).rejects.toThrow(TASK_CONFLICT_MESSAGE);

      expect(tx.task.update).not.toHaveBeenCalled();
      expect(tx.activityLog.create).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
      expect(tx.notification.create).not.toHaveBeenCalled();
      expect(enqueueTaskEvent).not.toHaveBeenCalled();
      expect(publishWebhookEvent).not.toHaveBeenCalled();
    });

    it("increments the current version atomically", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        version: 5
      });

      tx.task.update.mockResolvedValue({
        ...task,
        title: "Versioned update",
        version: 6
      });

      const result = await updateTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID,
        {
          title: "Versioned update",
          expectedVersion: 5
        }
      );

      expect(tx.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: TASK_ID,
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            version: 5
          },
          data: expect.objectContaining({
            title: "Versioned update",
            version: {
              increment: 1
            }
          })
        })
      );

      expect(result.version).toBe(6);
      expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
      expect(enqueueTaskEvent).toHaveBeenCalledTimes(1);
      expect(publishWebhookEvent).toHaveBeenCalledTimes(1);
    });

    it("rejects invalid expected versions", async () => {
      await expect(
        updateTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID,
          {
            title: "Invalid version",
            expectedVersion: 0
          }
        )
      ).rejects.toThrow(
        "Task version must be a positive integer"
      );

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(tx.task.update).not.toHaveBeenCalled();
    });

    it("translates a concurrent database update into a conflict", async () => {
      tx.task.update.mockRejectedValueOnce({
        code: "P2025",
        message: "Conditional update failed"
      });

      await expect(
        updateTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID,
          {
            title: "Concurrent update",
            expectedVersion: 1
          }
        )
      ).rejects.toThrow(TASK_CONFLICT_MESSAGE);

      expect(tx.activityLog.create).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
      expect(tx.notification.create).not.toHaveBeenCalled();
      expect(enqueueTaskEvent).not.toHaveBeenCalled();
      expect(publishWebhookEvent).not.toHaveBeenCalled();
    });

    it("preserves unrelated database errors", async () => {
      const databaseError = Object.assign(
        new Error("Database unavailable"),
        {
          code: "P1001"
        }
      );

      tx.task.update.mockRejectedValueOnce(databaseError);

      await expect(
        updateTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID,
          {
            title: "Database failure",
            expectedVersion: 1
          }
        )
      ).rejects.toBe(databaseError);

      expect(tx.auditLog.create).not.toHaveBeenCalled();
      expect(enqueueTaskEvent).not.toHaveBeenCalled();
      expect(publishWebhookEvent).not.toHaveBeenCalled();
    });
  });

  // ==========================================================
  // DELETE TASK
  // ==========================================================

  describe("deleteTask", () => {
    it("deletes a task and records activity and audit logs", async () => {
      const result = await deleteTask(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        ACTOR_ID
      );

      expect(result).toEqual({
        id: TASK_ID,
        deleted: true
      });

      expect(tx.task.delete).toHaveBeenCalledWith({
        where: {
          id: TASK_ID
        }
      });

      expect(tx.activityLog.create).toHaveBeenCalled();

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "TASK_DELETED",
            resourceType: "TASK",
            resourceId: TASK_ID
          })
        })
      );
    });

    it("rejects deleting a missing task", async () => {
      tx.task.findFirst.mockResolvedValue(null);

      await expect(
        deleteTask(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          ACTOR_ID
        )
      ).rejects.toThrow("Task not found");

      expect(tx.task.delete).not.toHaveBeenCalled();
    });
  });
});