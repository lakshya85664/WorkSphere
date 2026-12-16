
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    project: {
      findFirst: vi.fn()
    },
    task: {
      findMany: vi.fn()
    },
    activityLog: {
      findMany: vi.fn()
    }
  }
}));

vi.mock("../../config/database", () => ({
  prisma: prismaMock
}));

import { listOrganizationActivity } from "../activity.service";

const ORGANIZATION_ID = "org-1";
const PROJECT_ID = "project-1";
const TASK_ID = "task-1";

const activity = {
  id: "activity-1",
  organizationId: ORGANIZATION_ID,
  action: "CREATED",
  entityType: "TASK",
  entityId: TASK_ID,
  description: "Task created"
};

describe("Activity service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.project.findFirst.mockResolvedValue({
      id: PROJECT_ID
    });

    prismaMock.task.findMany.mockResolvedValue([
      { id: TASK_ID },
      { id: "task-2" }
    ]);

    prismaMock.activityLog.findMany.mockResolvedValue([activity]);
  });

  describe("listOrganizationActivity", () => {
    it("lists organization activity with the default limit", async () => {
      const result = await listOrganizationActivity(ORGANIZATION_ID);

      expect(result).toEqual([activity]);

      expect(prismaMock.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId: ORGANIZATION_ID },
          orderBy: { createdAt: "desc" },
          take: 50
        })
      );
    });

    it("filters activity by project and its tasks", async () => {
      await listOrganizationActivity(ORGANIZATION_ID, {
        projectId: PROJECT_ID
      });

      expect(prismaMock.project.findFirst).toHaveBeenCalledWith({
        where: {
          id: PROJECT_ID,
          organizationId: ORGANIZATION_ID
        },
        select: { id: true }
      });

      expect(prismaMock.task.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: ORGANIZATION_ID,
          projectId: PROJECT_ID
        },
        select: { id: true }
      });

      expect(prismaMock.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            OR: [
              {
                entityType: "PROJECT",
                entityId: PROJECT_ID
              },
              {
                entityType: "TASK",
                entityId: { in: [TASK_ID, "task-2"] }
              }
            ]
          }
        })
      );
    });

    it("rejects filtering by a project outside the organization", async () => {
      prismaMock.project.findFirst.mockResolvedValue(null);

      await expect(
        listOrganizationActivity(ORGANIZATION_ID, {
          projectId: PROJECT_ID
        })
      ).rejects.toThrow("Project not found");

      expect(prismaMock.activityLog.findMany).not.toHaveBeenCalled();
    });

    it("filters by entity type and entity ID", async () => {
      await listOrganizationActivity(ORGANIZATION_ID, {
        entityType: "task",
        entityId: TASK_ID
      });

      expect(prismaMock.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            entityType: "TASK",
            entityId: TASK_ID
          }
        })
      );
    });

    it("uses a custom result limit", async () => {
      await listOrganizationActivity(ORGANIZATION_ID, {
        limit: 10
      });

      expect(prismaMock.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10
        })
      );
    });

    it("returns an empty activity list when no records exist", async () => {
      prismaMock.activityLog.findMany.mockResolvedValue([]);

      const result = await listOrganizationActivity(ORGANIZATION_ID);

      expect(result).toEqual([]);
    });
  });
});
