
import { createHash, randomBytes } from "node:crypto";
import { InvitationStatus, OrganizationRole } from "@prisma/client";

import { prisma } from "../config/database";
import { AuthError } from "./auth.service";

const hashInvitationToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const roleRank: Record<OrganizationRole, number> = {
  OWNER: 5,
  ADMIN: 4,
  PROJECT_MANAGER: 3,
  TEAM_MEMBER: 2,
  AUDITOR: 1
};

const assertRoleManagement = (
  actorRole: OrganizationRole,
  targetRole: OrganizationRole,
  newRole?: OrganizationRole
): void => {
  if (actorRole !== "OWNER" && targetRole === "OWNER") {
    throw new AuthError("Only an owner can manage another owner", 403);
  }

  if (
    actorRole !== "OWNER" &&
    newRole &&
    roleRank[newRole] >= roleRank[actorRole]
  ) {
    throw new AuthError("You cannot assign this role", 403);
  }
};

export const listOrganizationMembers = async (
  organizationId: string
) => {
  return prisma.membership.findMany({
    where: {
      organizationId,
      isActive: true
    },
    select: {
      id: true,
      role: true,
      joinedAt: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          avatarUrl: true
        }
      }
    },
    orderBy: {
      joinedAt: "asc"
    }
  });
};

export const updateMemberRole = async (
  organizationId: string,
  membershipId: string,
  actorMembershipId: string,
  actorRole: OrganizationRole,
  newRole: OrganizationRole
) => {
  return prisma.$transaction(async (tx) => {
    const target = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId,
        isActive: true
      }
    });

    if (!target) {
      throw new AuthError("Active member not found", 404);
    }

    assertRoleManagement(actorRole, target.role, newRole);

    if (target.role === "OWNER" && newRole !== "OWNER") {
      const ownerCount = await tx.membership.count({
        where: {
          organizationId,
          role: "OWNER",
          isActive: true
        }
      });

      if (ownerCount <= 1) {
        throw new AuthError(
          "The organization must have at least one owner",
          400
        );
      }
    }

    const updated = await tx.membership.update({
      where: { id: membershipId },
      data: { role: newRole },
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
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "UPDATED",
        entityType: "MEMBERSHIP",
        entityId: membershipId,
        description: `Member role changed from ${target.role} to ${newRole}`,
        metadata: {
          previousRole: target.role,
          newRole
        }
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "MEMBER_ROLE_UPDATED",
        resourceType: "MEMBERSHIP",
        resourceId: membershipId,
        metadata: {
          previousRole: target.role,
          newRole
        }
      }
    });

    return updated;
  });
};

export const removeOrganizationMember = async (
  organizationId: string,
  membershipId: string,
  actorMembershipId: string,
  actorRole: OrganizationRole
) => {
  return prisma.$transaction(async (tx) => {
    const target = await tx.membership.findFirst({
      where: {
        id: membershipId,
        organizationId,
        isActive: true
      }
    });

    if (!target) {
      throw new AuthError("Active member not found", 404);
    }

    assertRoleManagement(actorRole, target.role);

    if (target.role === "OWNER") {
      const ownerCount = await tx.membership.count({
        where: {
          organizationId,
          role: "OWNER",
          isActive: true
        }
      });

      if (ownerCount <= 1) {
        throw new AuthError(
          "The last organization owner cannot be removed",
          400
        );
      }
    }

    const updated = await tx.membership.update({
      where: { id: membershipId },
      data: { isActive: false },
      select: {
        id: true,
        role: true,
        userId: true
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "DELETED",
        entityType: "MEMBERSHIP",
        entityId: membershipId,
        description: "Organization member removed"
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "MEMBER_REMOVED",
        resourceType: "MEMBERSHIP",
        resourceId: membershipId
      }
    });

    return updated;
  });
};

export const createOrganizationInvitation = async (
  organizationId: string,
  actorMembershipId: string,
  actorRole: OrganizationRole,
  email: string,
  role: OrganizationRole
) => {
  if (role === "OWNER") {
    throw new AuthError(
      "Owner role cannot be assigned through an invitation",
      400
    );
  }

  if (actorRole !== "OWNER" && roleRank[role] >= roleRank[actorRole]) {
    throw new AuthError("You cannot invite someone with this role", 403);
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingMembership = await prisma.membership.findFirst({
    where: {
      organizationId,
      isActive: true,
      user: {
        email: normalizedEmail
      }
    }
  });

  if (existingMembership) {
    throw new AuthError("This user is already an organization member", 409);
  }

  const existingInvitation = await prisma.invitation.findFirst({
    where: {
      organizationId,
      email: normalizedEmail,
      status: "PENDING",
      expiresAt: { gt: new Date() }
    }
  });

  if (existingInvitation) {
    throw new AuthError("A pending invitation already exists for this email", 409);
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invitation = await prisma.$transaction(async (tx) => {
    const created = await tx.invitation.create({
      data: {
        organizationId,
        email: normalizedEmail,
        role,
        tokenHash: hashInvitationToken(token),
        invitedByMembershipId: actorMembershipId,
        expiresAt
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        createdAt: true
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "CREATED",
        entityType: "INVITATION",
        entityId: created.id,
        description: `Invitation created for ${normalizedEmail}`,
        metadata: { role }
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "INVITATION_CREATED",
        resourceType: "INVITATION",
        resourceId: created.id,
        metadata: { email: normalizedEmail, role }
      }
    });

    return created;
  });

  // The raw token is returned once so it can be delivered to the invitee.
  // Replace this response with email delivery when the integration is added.
  return {
    invitation,
    invitationToken: token
  };
};

export const listOrganizationInvitations = async (
  organizationId: string
) => {
  const now = new Date();

  await prisma.invitation.updateMany({
    where: {
      organizationId,
      status: "PENDING",
      expiresAt: { lte: now }
    },
    data: {
      status: "EXPIRED"
    }
  });

  return prisma.invitation.findMany({
    where: { organizationId },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      acceptedAt: true,
      createdAt: true,
      invitedBy: {
        select: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });
};

export const acceptOrganizationInvitation = async (
  userId: string,
  token: string
) => {
  const tokenHash = hashInvitationToken(token);

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { tokenHash },
      include: {
        organization: true
      }
    });

    if (!invitation) {
      throw new AuthError("Invalid invitation token", 404);
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new AuthError("This invitation is no longer pending", 400);
    }

    if (invitation.expiresAt <= new Date()) {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: "EXPIRED" }
      });

      throw new AuthError("This invitation has expired", 400);
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isActive: true
      }
    });

    if (!user || !user.isActive) {
      throw new AuthError("Active user account required", 403);
    }

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new AuthError(
        "This invitation belongs to a different email address",
        403
      );
    }

    if (!invitation.organization.isActive) {
      throw new AuthError("This organization is inactive", 400);
    }

    const existingMembership = await tx.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: invitation.organizationId,
          userId
        }
      }
    });

    if (existingMembership?.isActive) {
      throw new AuthError("You are already a member of this organization", 409);
    }

    const membership = existingMembership
      ? await tx.membership.update({
          where: { id: existingMembership.id },
          data: {
            role: invitation.role,
            isActive: true,
            joinedAt: new Date()
          }
        })
      : await tx.membership.create({
          data: {
            organizationId: invitation.organizationId,
            userId,
            role: invitation.role
          }
        });

    await tx.invitation.update({
      where: { id: invitation.id },
      data: {
        status: "ACCEPTED",
        acceptedByUserId: userId,
        acceptedAt: new Date()
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId: invitation.organizationId,
        actorMembershipId: membership.id,
        action: "CREATED",
        entityType: "MEMBERSHIP",
        entityId: membership.id,
        description: "A user joined the organization through an invitation"
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId: invitation.organizationId,
        actorMembershipId: membership.id,
        action: "INVITATION_ACCEPTED",
        resourceType: "INVITATION",
        resourceId: invitation.id
      }
    });

    return {
      membership,
      organization: {
        id: invitation.organization.id,
        name: invitation.organization.name,
        slug: invitation.organization.slug
      }
    };
  });
};

export const revokeOrganizationInvitation = async (
  organizationId: string,
  invitationId: string,
  actorMembershipId: string
) => {
  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findFirst({
      where: {
        id: invitationId,
        organizationId
      }
    });

    if (!invitation) {
      throw new AuthError("Invitation not found", 404);
    }

    if (invitation.status !== "PENDING") {
      throw new AuthError("Only pending invitations can be revoked", 400);
    }

    const updated = await tx.invitation.update({
      where: { id: invitationId },
      data: { status: "REVOKED" },
      select: {
        id: true,
        email: true,
        status: true
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "UPDATED",
        entityType: "INVITATION",
        entityId: invitationId,
        description: `Invitation revoked for ${invitation.email}`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "INVITATION_REVOKED",
        resourceType: "INVITATION",
        resourceId: invitationId
      }
    });

    return updated;
  });
};
