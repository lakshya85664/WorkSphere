
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  transactionMock,
  organizationCreateMock,
  organizationFindManyMock,
  organizationFindFirstMock,
  membershipCreateMock,
  activityLogCreateMock,
  auditLogCreateMock,
  organizationUpdateMock
} = vi.hoisted(() => ({
  transactionMock: vi.fn(),
  organizationCreateMock: vi.fn(),
  organizationFindManyMock: vi.fn(),
  organizationFindFirstMock: vi.fn(),
  membershipCreateMock: vi.fn(),
  activityLogCreateMock: vi.fn(),
  auditLogCreateMock: vi.fn(),
  organizationUpdateMock: vi.fn()
}));

vi.mock("../../config/database", () => ({
  prisma: {
    $transaction: transactionMock,
    organization: {
      findMany: organizationFindManyMock,
      findFirst: organizationFindFirstMock
    }
  }
}));

import {
  createOrganization,
  getUserOrganizations,
  getOrganizationById,
  updateOrganization
} from "../organization.service";

const mockOrganization = {
  id: "org-test-001",
  name: "WorkSphere Demo",
  slug: "worksphere-demo",
  description: "Test organization",
  logoUrl: null,
  isActive: true
};

const mockMembership = {
  id: "membership-test-001",
  userId: "user-test-001",
  organizationId: "org-test-001",
  role: "OWNER",
  isActive: true
};

describe("Organization Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    transactionMock.mockImplementation(async (callback) =>
      callback({
        organization: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: organizationCreateMock,
          update: organizationUpdateMock
        },
        membership: {
          create: membershipCreateMock
        },
        activityLog: {
          create: activityLogCreateMock
        },
        auditLog: {
          create: auditLogCreateMock
        }
      })
    );

    organizationCreateMock.mockResolvedValue(mockOrganization);
    membershipCreateMock.mockResolvedValue(mockMembership);
    activityLogCreateMock.mockResolvedValue({});
    auditLogCreateMock.mockResolvedValue({});
    organizationUpdateMock.mockResolvedValue({
      ...mockOrganization,
      description: "Updated description"
    });
  });

  it("creates an organization and assigns the creator as OWNER", async () => {
    const result = await createOrganization("user-test-001", {
      name: "WorkSphere Demo",
      description: "Test organization"
    });

    expect(result.organization).toEqual(mockOrganization);
    expect(result.membership.role).toBe("OWNER");

    expect(organizationCreateMock).toHaveBeenCalled();
    expect(membershipCreateMock).toHaveBeenCalledWith({
      data: {
        organizationId: "org-test-001",
        userId: "user-test-001",
        role: "OWNER"
      }
    });

    expect(activityLogCreateMock).toHaveBeenCalled();
    expect(auditLogCreateMock).toHaveBeenCalled();
  });

  it("lists organizations belonging to the specified user", async () => {
    organizationFindManyMock.mockResolvedValue([
      {
        ...mockOrganization,
        memberships: [mockMembership]
      }
    ]);

    const result = await getUserOrganizations("user-test-001");

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("org-test-001");

    expect(organizationFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          memberships: {
            some: {
              userId: "user-test-001",
              isActive: true
            }
          }
        })
      })
    );
  });

  it("retrieves an active organization by ID", async () => {
    organizationFindFirstMock.mockResolvedValue(mockOrganization);

    const result = await getOrganizationById("org-test-001");

    expect(result).toEqual(mockOrganization);

    expect(organizationFindFirstMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "org-test-001",
          isActive: true
        }
      })
    );
  });

  it("returns null when an organization does not exist", async () => {
    organizationFindFirstMock.mockResolvedValue(null);

    const result = await getOrganizationById("missing-org");

    expect(result).toBeNull();
  });

  it("updates organization details and records audit activity", async () => {
    const result = await updateOrganization(
      "org-test-001",
      "membership-test-001",
      {
        description: "Updated description"
      }
    );

    expect(result.description).toBe("Updated description");
    expect(organizationUpdateMock).toHaveBeenCalled();
    expect(activityLogCreateMock).toHaveBeenCalled();
    expect(auditLogCreateMock).toHaveBeenCalled();
  });
});
