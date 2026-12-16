
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  membershipFindMany: vi.fn(),
  membershipFindFirst: vi.fn(),
  membershipFindUnique: vi.fn(),
  membershipCount: vi.fn(),
  membershipCreate: vi.fn(),
  membershipUpdate: vi.fn(),

  invitationFindFirst: vi.fn(),
  invitationFindUnique: vi.fn(),
  invitationCreate: vi.fn(),
  invitationUpdate: vi.fn(),

  userFindUnique: vi.fn(),

  activityCreate: vi.fn(),
  auditCreate: vi.fn(),

  transaction: vi.fn()
}));

vi.mock("../../config/database", () => ({
  prisma: {
    membership: {
      findMany: mocks.membershipFindMany,
      findFirst: mocks.membershipFindFirst,
      findUnique: mocks.membershipFindUnique,
      count: mocks.membershipCount,
      create: mocks.membershipCreate,
      update: mocks.membershipUpdate
    },
    invitation: {
      findFirst: mocks.invitationFindFirst,
      findUnique: mocks.invitationFindUnique,
      create: mocks.invitationCreate,
      update: mocks.invitationUpdate
    },
    user: {
      findUnique: mocks.userFindUnique
    },
    activityLog: {
      create: mocks.activityCreate
    },
    auditLog: {
      create: mocks.auditCreate
    },
    $transaction: mocks.transaction
  }
}));

import {
  listOrganizationMembers,
  updateMemberRole,
  removeOrganizationMember,
  createOrganizationInvitation,
  acceptOrganizationInvitation,
  revokeOrganizationInvitation
} from "../team.service";

import { AuthError } from "../auth.service";

const organizationId = "org-test-001";
const ownerMembershipId = "owner-membership-001";
const memberMembershipId = "member-membership-001";
const userId = "user-test-001";

const mockMember = {
  id: memberMembershipId,
  organizationId,
  userId,
  role: "TEAM_MEMBER",
  isActive: true
};

const mockInvitation = {
  id: "invitation-test-001",
  organizationId,
  email: "invitee@test.com",
  role: "TEAM_MEMBER",
  status: "PENDING",
  tokenHash: "hashed-token",
  invitedByMembershipId: ownerMembershipId,
  expiresAt: new Date(Date.now() + 86400000),
  organization: {
    id: organizationId,
    name: "Test Organization",
    slug: "test-organization",
    isActive: true
  }
};

const tx = {
  membership: {
    findFirst: mocks.membershipFindFirst,
    findUnique: mocks.membershipFindUnique,
    count: mocks.membershipCount,
    create: mocks.membershipCreate,
    update: mocks.membershipUpdate
  },
  invitation: {
    findFirst: mocks.invitationFindFirst,
    findUnique: mocks.invitationFindUnique,
    create: mocks.invitationCreate,
    update: mocks.invitationUpdate
  },
  user: {
    findUnique: mocks.userFindUnique
  },
  activityLog: {
    create: mocks.activityCreate
  },
  auditLog: {
    create: mocks.auditCreate
  }
};

describe("Team and Invitation Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.transaction.mockImplementation(
      async (callback) => callback(tx)
    );

    mocks.activityCreate.mockResolvedValue({});
    mocks.auditCreate.mockResolvedValue({});
  });

  it("lists active organization members", async () => {
    mocks.membershipFindMany.mockResolvedValue([mockMember]);

    const result = await listOrganizationMembers(organizationId);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(memberMembershipId);

    expect(mocks.membershipFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId,
          isActive: true
        }
      })
    );
  });

  it("updates a member role and records audit activity", async () => {
    mocks.membershipFindFirst.mockResolvedValue(mockMember);
    mocks.membershipUpdate.mockResolvedValue({
      id: memberMembershipId,
      role: "PROJECT_MANAGER"
    });

    const result = await updateMemberRole(
      organizationId,
      memberMembershipId,
      ownerMembershipId,
      "OWNER",
      "PROJECT_MANAGER"
    );

    expect(result.role).toBe("PROJECT_MANAGER");
    expect(mocks.membershipUpdate).toHaveBeenCalled();
    expect(mocks.activityCreate).toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalled();
  });

  it("prevents removal of the last organization owner", async () => {
    mocks.membershipFindFirst.mockResolvedValue({
      ...mockMember,
      role: "OWNER"
    });

    mocks.membershipCount.mockResolvedValue(1);

    await expect(
      removeOrganizationMember(
        organizationId,
        memberMembershipId,
        ownerMembershipId,
        "OWNER"
      )
    ).rejects.toThrow("last organization owner");

    expect(mocks.membershipUpdate).not.toHaveBeenCalled();
  });

  it("creates an invitation and returns its one-time token", async () => {
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.invitationFindFirst.mockResolvedValue(null);

    mocks.invitationCreate.mockResolvedValue({
      id: "invitation-test-001",
      email: "invitee@test.com",
      role: "TEAM_MEMBER",
      status: "PENDING"
    });

    const result = await createOrganizationInvitation(
      organizationId,
      ownerMembershipId,
      "OWNER",
      "invitee@test.com",
      "TEAM_MEMBER"
    );

    expect(result.invitation.email).toBe("invitee@test.com");
    expect(result.invitationToken).toBeTruthy();
    expect(result.invitationToken.length).toBeGreaterThan(20);
    expect(mocks.invitationCreate).toHaveBeenCalled();
    expect(mocks.activityCreate).toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalled();
  });

  it("rejects invitation acceptance when the email does not match", async () => {
    mocks.invitationFindUnique.mockResolvedValue(mockInvitation);

    mocks.userFindUnique.mockResolvedValue({
      id: userId,
      email: "different@test.com",
      isActive: true
    });

    await expect(
      acceptOrganizationInvitation(userId, "valid-token-for-test")
    ).rejects.toThrow("different email address");

    expect(mocks.membershipCreate).not.toHaveBeenCalled();
    expect(mocks.invitationUpdate).not.toHaveBeenCalled();
  });

  it("accepts a valid invitation and creates membership", async () => {
    mocks.invitationFindUnique.mockResolvedValue(mockInvitation);

    mocks.userFindUnique.mockResolvedValue({
      id: userId,
      email: "invitee@test.com",
      isActive: true
    });

    mocks.membershipFindUnique.mockResolvedValue(null);

    mocks.membershipCreate.mockResolvedValue({
      id: "new-membership-001",
      organizationId,
      userId,
      role: "TEAM_MEMBER",
      isActive: true
    });

    mocks.invitationUpdate.mockResolvedValue({
      ...mockInvitation,
      status: "ACCEPTED"
    });

    const result = await acceptOrganizationInvitation(
      userId,
      "valid-token-for-test"
    );

    expect(result.membership.role).toBe("TEAM_MEMBER");
    expect(result.organization.id).toBe(organizationId);
    expect(mocks.membershipCreate).toHaveBeenCalled();
    expect(mocks.invitationUpdate).toHaveBeenCalled();
    expect(mocks.activityCreate).toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalled();
  });

  it("revokes a pending invitation and records audit activity", async () => {
    mocks.invitationFindFirst.mockResolvedValue(mockInvitation);

    mocks.invitationUpdate.mockResolvedValue({
      id: mockInvitation.id,
      email: mockInvitation.email,
      status: "REVOKED"
    });

    const result = await revokeOrganizationInvitation(
      organizationId,
      mockInvitation.id,
      ownerMembershipId
    );

    expect(result.status).toBe("REVOKED");
    expect(mocks.invitationUpdate).toHaveBeenCalled();
    expect(mocks.activityCreate).toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalled();
  });

  it("rejects attempts to invite someone as an owner", async () => {
    await expect(
      createOrganizationInvitation(
        organizationId,
        ownerMembershipId,
        "OWNER",
        "newuser@test.com",
        "OWNER"
      )
    ).rejects.toThrow("Owner role cannot be assigned");

    expect(mocks.invitationCreate).not.toHaveBeenCalled();
  });
});
