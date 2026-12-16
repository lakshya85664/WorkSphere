
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { OrganizationRole } from "@prisma/client";

import {
  listOrganizationMembers,
  updateMemberRole,
  removeOrganizationMember,
  createOrganizationInvitation,
  listOrganizationInvitations,
  acceptOrganizationInvitation,
  revokeOrganizationInvitation
} from "../services/team.service";

import { AuthError } from "../services/auth.service";

const roleSchema = z.nativeEnum(OrganizationRole);

const updateRoleSchema = z.object({
  role: roleSchema.refine((role) => role !== "OWNER", {
    message: "Owner role cannot be assigned through this endpoint"
  })
});

const createInvitationSchema = z.object({
  email: z.string().trim().email().max(254),
  role: roleSchema.refine((role) => role !== "OWNER", {
    message: "Owner role cannot be assigned through an invitation"
  })
});

const acceptInvitationSchema = z.object({
  token: z.string().min(20).max(500)
});

const getContext = (req: Request) => {
  const organizationId = req.params.organizationId;
  const membership = req.membership;

  if (typeof organizationId !== "string" || !membership) {
    throw new AuthError("Organization membership required", 403);
  }

  return { organizationId, membership };
};

export const listMembers = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId } = getContext(req);
    const members = await listOrganizationMembers(organizationId);
    res.status(200).json({ success: true, data: { members } });
  } catch (error) {
    next(error);
  }
};

export const changeMemberRole = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const membershipId = req.params.membershipId;

    if (typeof membershipId !== "string") {
      throw new AuthError("Invalid membership ID", 400);
    }

    const parsed = updateRoleSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role",
        errors: parsed.error.flatten()
      });
      return;
    }

    const updated = await updateMemberRole(
      organizationId,
      membershipId,
      membership.id,
      membership.role,
      parsed.data.role
    );

    res.status(200).json({
      success: true,
      message: "Member role updated",
      data: { member: updated }
    });
  } catch (error) {
    next(error);
  }
};

export const removeMember = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const membershipId = req.params.membershipId;

    if (typeof membershipId !== "string") {
      throw new AuthError("Invalid membership ID", 400);
    }

    const removed = await removeOrganizationMember(
      organizationId,
      membershipId,
      membership.id,
      membership.role
    );

    res.status(200).json({
      success: true,
      message: "Member removed",
      data: { membership: removed }
    });
  } catch (error) {
    next(error);
  }
};

export const createInvitation = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const parsed = createInvitationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const result = await createOrganizationInvitation(
      organizationId,
      membership.id,
      membership.role,
      parsed.data.email,
      parsed.data.role
    );

    res.status(201).json({
      success: true,
      message: "Invitation created",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

export const listInvitations = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId } = getContext(req);
    const invitations = await listOrganizationInvitations(organizationId);

    res.status(200).json({
      success: true,
      data: { invitations }
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    if (!req.auth?.userId) {
      throw new AuthError("Authentication required", 401);
    }

    const parsed = acceptInvitationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation token",
        errors: parsed.error.flatten()
      });
      return;
    }

    const result = await acceptOrganizationInvitation(
      req.auth.userId,
      parsed.data.token
    );

    res.status(200).json({
      success: true,
      message: "Invitation accepted",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

export const revokeInvitation = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  try {
    const { organizationId, membership } = getContext(req);
    const invitationId = req.params.invitationId;

    if (typeof invitationId !== "string") {
      throw new AuthError("Invalid invitation ID", 400);
    }

    const invitation = await revokeOrganizationInvitation(
      organizationId,
      invitationId,
      membership.id
    );

    res.status(200).json({
      success: true,
      message: "Invitation revoked",
      data: { invitation }
    });
  } catch (error) {
    next(error);
  }
};
