
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $transaction: vi.fn(),
    task: {
      findFirst: vi.fn()
    },
    comment: {
      findMany: vi.fn()
    }
  }
}));

vi.mock("../../config/database", () => ({
  prisma: prismaMock
}));

import {
  createComment,
  listComments,
  updateComment,
  deleteComment
} from "../comment.service";

const ORGANIZATION_ID = "org-1";
const PROJECT_ID = "project-1";
const TASK_ID = "task-1";
const COMMENT_ID = "comment-1";
const OWNER_ID = "membership-owner";
const MEMBER_ID = "membership-member";
const COMMENTER_ID = "membership-commenter";

const task = {
  id: TASK_ID,
  title: "Implement task API",
  createdByMembershipId: OWNER_ID,
  assignedToMembershipId: MEMBER_ID
};

const comment = {
  id: COMMENT_ID,
  organizationId: ORGANIZATION_ID,
  taskId: TASK_ID,
  authorMembershipId: OWNER_ID,
  content: "Initial comment"
};

const tx = {
  task: {
    findFirst: vi.fn()
  },
  comment: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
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
) => callback(tx);

describe("Comment service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.$transaction.mockImplementation(runTransaction);

    prismaMock.task.findFirst.mockResolvedValue(task);
    prismaMock.comment.findMany.mockResolvedValue([comment]);

    tx.task.findFirst.mockResolvedValue(task);
    tx.comment.create.mockResolvedValue(comment);
    tx.comment.findFirst.mockResolvedValue(comment);
    tx.comment.findMany.mockResolvedValue([comment]);
    tx.comment.update.mockResolvedValue({
      ...comment,
      content: "Updated comment"
    });
    tx.comment.delete.mockResolvedValue(comment);

    tx.activityLog.create.mockResolvedValue({});
    tx.auditLog.create.mockResolvedValue({});
    tx.notification.create.mockResolvedValue({});
  });

  describe("createComment", () => {
    it("creates a comment and records activity and audit logs", async () => {
      const result = await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        OWNER_ID,
        { content: "Initial comment" }
      );

      expect(result).toEqual(comment);

      expect(tx.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            organizationId: ORGANIZATION_ID,
            taskId: TASK_ID,
            authorMembershipId: OWNER_ID,
            content: "Initial comment"
          }
        })
      );

      expect(tx.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "COMMENTED",
            entityType: "TASK",
            entityId: TASK_ID
          })
        })
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "COMMENT_CREATED",
            resourceType: "COMMENT"
          })
        })
      );
    });

    it("notifies the task creator and assignee when another member comments", async () => {
      await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENTER_ID,
        { content: "Progress update" }
      );

      expect(tx.notification.create).toHaveBeenCalledTimes(2);

      expect(tx.notification.create).toHaveBeenCalledWith({
        data: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: OWNER_ID,
          type: "TASK_COMMENTED",
          title: "New comment on your task",
          message: 'A new comment was added to "Implement task API".',
          link: `/tasks?taskId=${TASK_ID}`
        }
      });

      expect(tx.notification.create).toHaveBeenCalledWith({
        data: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID,
          type: "TASK_COMMENTED",
          title: "New comment on your task",
          message: 'A new comment was added to "Implement task API".',
          link: `/tasks?taskId=${TASK_ID}`
        }
      });
    });

    it("does not notify the comment author", async () => {
      await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        OWNER_ID,
        { content: "My own comment" }
      );

      expect(tx.notification.create).toHaveBeenCalledTimes(1);

      expect(tx.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientMembershipId: MEMBER_ID
          })
        })
      );

      expect(tx.notification.create).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientMembershipId: OWNER_ID
          })
        })
      );
    });

    it("sends only one notification when creator and assignee are the same member", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        createdByMembershipId: MEMBER_ID,
        assignedToMembershipId: MEMBER_ID
      });

      await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENTER_ID,
        { content: "Shared responsibility update" }
      );

      expect(tx.notification.create).toHaveBeenCalledTimes(1);

      expect(tx.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipientMembershipId: MEMBER_ID
          })
        })
      );
    });

    it("does not create a notification for the actor when they are both creator and assignee", async () => {
      tx.task.findFirst.mockResolvedValue({
        ...task,
        createdByMembershipId: OWNER_ID,
        assignedToMembershipId: OWNER_ID
      });

      await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        OWNER_ID,
        { content: "Owner comment" }
      );

      expect(tx.notification.create).not.toHaveBeenCalled();
    });

    it("rejects creating a comment on a missing task", async () => {
      tx.task.findFirst.mockResolvedValue(null);

      await expect(
        createComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          OWNER_ID,
          { content: "Invalid comment" }
        )
      ).rejects.toThrow("Task not found");

      expect(tx.comment.create).not.toHaveBeenCalled();
      expect(tx.notification.create).not.toHaveBeenCalled();
    });

    it("scopes task lookup to the organization and project", async () => {
      await createComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        OWNER_ID,
        { content: "Scoped comment" }
      );

      expect(tx.task.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: TASK_ID,
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            project: { status: { not: "ARCHIVED" } }
          }
        })
      );
    });

    it("propagates notification failures so the transaction can roll back", async () => {
      tx.notification.create.mockRejectedValue(
        new Error("Notification database failure")
      );

      await expect(
        createComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          COMMENTER_ID,
          { content: "Comment with notification failure" }
        )
      ).rejects.toThrow("Notification database failure");

      expect(tx.comment.create).toHaveBeenCalled();
      expect(tx.notification.create).toHaveBeenCalled();
    });
  });

  describe("listComments", () => {
    it("lists comments in chronological order", async () => {
      const result = await listComments(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID
      );

      expect(result).toEqual([comment]);

      expect(prismaMock.task.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: TASK_ID,
            organizationId: ORGANIZATION_ID,
            projectId: PROJECT_ID,
            project: { status: { not: "ARCHIVED" } }
          }
        })
      );

      expect(prismaMock.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            taskId: TASK_ID
          },
          orderBy: { createdAt: "asc" }
        })
      );
    });

    it("rejects listing comments for a missing task", async () => {
      prismaMock.task.findFirst.mockResolvedValue(null);

      await expect(
        listComments(ORGANIZATION_ID, PROJECT_ID, TASK_ID)
      ).rejects.toThrow("Task not found");

      expect(prismaMock.comment.findMany).not.toHaveBeenCalled();
    });
  });

  describe("updateComment", () => {
    it("allows the comment author to edit their comment", async () => {
      const result = await updateComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENT_ID,
        OWNER_ID,
        "OWNER",
        "Updated comment"
      );

      expect(result.content).toBe("Updated comment");

      expect(tx.comment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: COMMENT_ID },
          data: { content: "Updated comment" }
        })
      );

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "COMMENT_UPDATED",
            resourceId: COMMENT_ID
          })
        })
      );
    });

    it("allows an organization admin to moderate another member's comment", async () => {
      tx.comment.findFirst.mockResolvedValue({
        ...comment,
        authorMembershipId: MEMBER_ID
      });

      await updateComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENT_ID,
        OWNER_ID,
        "ADMIN",
        "Moderated comment"
      );

      expect(tx.comment.update).toHaveBeenCalled();
    });

    it("rejects editing another member's comment without moderation permission", async () => {
      tx.comment.findFirst.mockResolvedValue({
        ...comment,
        authorMembershipId: MEMBER_ID
      });

      await expect(
        updateComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          COMMENT_ID,
          OWNER_ID,
          "MEMBER",
          "Unauthorized edit"
        )
      ).rejects.toThrow("You cannot edit this comment");

      expect(tx.comment.update).not.toHaveBeenCalled();
    });

    it("rejects updating a missing comment", async () => {
      tx.comment.findFirst.mockResolvedValue(null);

      await expect(
        updateComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          COMMENT_ID,
          OWNER_ID,
          "OWNER",
          "Updated comment"
        )
      ).rejects.toThrow("Comment not found");

      expect(tx.comment.update).not.toHaveBeenCalled();
    });
  });

  describe("deleteComment", () => {
    it("allows the author to delete their comment and records audit history", async () => {
      const result = await deleteComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENT_ID,
        OWNER_ID,
        "OWNER"
      );

      expect(result).toEqual({
        id: COMMENT_ID,
        deleted: true
      });

      expect(tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "COMMENT_DELETED",
            resourceId: COMMENT_ID
          })
        })
      );

      expect(tx.comment.delete).toHaveBeenCalledWith({
        where: { id: COMMENT_ID }
      });

      expect(tx.activityLog.create).toHaveBeenCalled();
    });

    it("allows a project manager to moderate another member's comment", async () => {
      tx.comment.findFirst.mockResolvedValue({
        ...comment,
        authorMembershipId: MEMBER_ID
      });

      const result = await deleteComment(
        ORGANIZATION_ID,
        PROJECT_ID,
        TASK_ID,
        COMMENT_ID,
        OWNER_ID,
        "PROJECT_MANAGER"
      );

      expect(result.deleted).toBe(true);
      expect(tx.comment.delete).toHaveBeenCalled();
    });

    it("rejects deleting another member's comment without permission", async () => {
      tx.comment.findFirst.mockResolvedValue({
        ...comment,
        authorMembershipId: MEMBER_ID
      });

      await expect(
        deleteComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          COMMENT_ID,
          OWNER_ID,
          "MEMBER"
        )
      ).rejects.toThrow("You cannot delete this comment");

      expect(tx.comment.delete).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
    });

    it("rejects deleting a missing comment", async () => {
      tx.comment.findFirst.mockResolvedValue(null);

      await expect(
        deleteComment(
          ORGANIZATION_ID,
          PROJECT_ID,
          TASK_ID,
          COMMENT_ID,
          OWNER_ID,
          "OWNER"
        )
      ).rejects.toThrow("Comment not found");

      expect(tx.comment.delete).not.toHaveBeenCalled();
    });
  });
});
