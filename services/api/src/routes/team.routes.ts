
import { Router } from "express";

import {
  listMembers,
  changeMemberRole,
  removeMember,
  createInvitation,
  listInvitations,
  revokeInvitation
} from "../controllers/team.controller";

import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

// Members: all active organization members can view.
router.get(
  "/organizations/:organizationId/members",
  authorizeOrganization(),
  listMembers
);

// Membership changes: only owners and admins.
router.patch(
  "/organizations/:organizationId/members/:membershipId/role",
  authorizeOrganization("OWNER", "ADMIN"),
  changeMemberRole
);

router.delete(
  "/organizations/:organizationId/members/:membershipId",
  authorizeOrganization("OWNER", "ADMIN"),
  removeMember
);

// Invitations: only owners and admins.
router.post(
  "/organizations/:organizationId/invitations",
  authorizeOrganization("OWNER", "ADMIN"),
  createInvitation
);

router.get(
  "/organizations/:organizationId/invitations",
  authorizeOrganization("OWNER", "ADMIN"),
  listInvitations
);

router.delete(
  "/organizations/:organizationId/invitations/:invitationId",
  authorizeOrganization("OWNER", "ADMIN"),
  revokeInvitation
);

export default router;
