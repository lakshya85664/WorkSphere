
import { prisma } from "../config/database";
import { AuthError } from "./auth.service";

export interface ActivityFilters {
  projectId?: string;
  entityType?: string;
  entityId?: string;
  limit?: number;
}

export const listOrganizationActivity = async (
  organizationId: string,
  filters: ActivityFilters = {}
) => {
  const where: Record<string, unknown> = { organizationId };

  if (filters.entityType) {
    where.entityType = filters.entityType.toUpperCase();
  }

  if (filters.entityId) {
    where.entityId = filters.entityId;
  }

  if (filters.projectId) {
    const project = await prisma.project.findFirst({
      where: {
        id: filters.projectId,
        organizationId
      },
      select: { id: true }
    });

    if (!project) throw new AuthError("Project not found", 404);

    const tasks = await prisma.task.findMany({
      where: {
        organizationId,
        projectId: filters.projectId
      },
      select: { id: true }
    });

    const taskIds = tasks.map((task) => task.id);

    where.OR = [
      {
        entityType: "PROJECT",
        entityId: filters.projectId
      },
      {
        entityType: "TASK",
        entityId: { in: taskIds }
      }
    ];
  }

  return prisma.activityLog.findMany({
    where,
    include: {
      actor: {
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
    },
    orderBy: { createdAt: "desc" },
    take: filters.limit ?? 50
  });
};
