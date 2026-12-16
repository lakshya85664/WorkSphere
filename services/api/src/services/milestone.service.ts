
import { ActivityAction, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { AuthError } from "./auth.service";

export interface CreateMilestoneInput {
  name: string;
  description?: string;
  dueDate?: string | null;
}

export interface UpdateMilestoneInput {
  name?: string;
  description?: string | null;
  dueDate?: string | null;
}

const milestoneInclude = {
  _count: {
    select: {
      tasks: true
    }
  }
} satisfies Prisma.MilestoneInclude;

const ensureProjectExists = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  projectId: string
) => {
  const project = await tx.project.findFirst({
    where: { id: projectId, organizationId }
  });

  if (!project) {
    throw new AuthError("Project not found", 404);
  }

  if (project.status === "ARCHIVED") {
    throw new AuthError("Cannot modify milestones of an archived project", 400);
  }

  return project;
};

export const createMilestone = async (
  organizationId: string,
  projectId: string,
  actorMembershipId: string,
  input: CreateMilestoneInput
) => {
  return prisma.$transaction(async (tx) => {
    await ensureProjectExists(tx, organizationId, projectId);

    const milestone = await tx.milestone.create({
      data: {
        organizationId,
        projectId,
        name: input.name,
        description: input.description,
        dueDate: input.dueDate ? new Date(input.dueDate) : null
      },
      include: milestoneInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.CREATED,
        entityType: "MILESTONE",
        entityId: milestone.id,
        description: `Milestone "${milestone.name}" created`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "MILESTONE_CREATED",
        resourceType: "MILESTONE",
        resourceId: milestone.id
      }
    });

    return milestone;
  });
};

export const listMilestones = async (
  organizationId: string,
  projectId: string
) => {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true }
  });

  if (!project) {
    throw new AuthError("Project not found", 404);
  }

  return prisma.milestone.findMany({
    where: {
      organizationId,
      projectId
    },
    include: {
      ...milestoneInclude,
      tasks: {
        select: {
          id: true,
          title: true,
          status: true
        }
      }
    },
    orderBy: {
      createdAt: "asc"
    }
  });
};

export const updateMilestone = async (
  organizationId: string,
  projectId: string,
  milestoneId: string,
  actorMembershipId: string,
  input: UpdateMilestoneInput
) => {
  return prisma.$transaction(async (tx) => {
    await ensureProjectExists(tx, organizationId, projectId);

    const existing = await tx.milestone.findFirst({
      where: {
        id: milestoneId,
        organizationId,
        projectId
      }
    });

    if (!existing) {
      throw new AuthError("Milestone not found", 404);
    }

    const updated = await tx.milestone.update({
      where: { id: milestoneId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {})
      },
      include: milestoneInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.UPDATED,
        entityType: "MILESTONE",
        entityId: milestoneId,
        description: `Milestone "${updated.name}" updated`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "MILESTONE_UPDATED",
        resourceType: "MILESTONE",
        resourceId: milestoneId
      }
    });

    return updated;
  });
};

export const completeMilestone = async (
  organizationId: string,
  projectId: string,
  milestoneId: string,
  actorMembershipId: string
) => {
  return prisma.$transaction(async (tx) => {
    await ensureProjectExists(tx, organizationId, projectId);

    const existing = await tx.milestone.findFirst({
      where: {
        id: milestoneId,
        organizationId,
        projectId
      }
    });

    if (!existing) {
      throw new AuthError("Milestone not found", 404);
    }

    if (existing.completedAt) {
      throw new AuthError("Milestone is already completed", 400);
    }

    const completed = await tx.milestone.update({
      where: { id: milestoneId },
      data: {
        completedAt: new Date()
      },
      include: milestoneInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.COMPLETED,
        entityType: "MILESTONE",
        entityId: milestoneId,
        description: `Milestone "${completed.name}" completed`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "MILESTONE_COMPLETED",
        resourceType: "MILESTONE",
        resourceId: milestoneId
      }
    });

    return completed;
  });
};
