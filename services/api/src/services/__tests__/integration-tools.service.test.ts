import {
  describe,
  it,
  expect,
  vi,
  beforeEach
} from "vitest";

const mocks = vi.hoisted(() => ({
  findMembership: vi.fn(),
  listTasks: vi.fn()
}));

vi.mock("../../config/database", () => ({
  prisma: {
    membership: {
      findFirst: mocks.findMembership
    }
  }
}));

vi.mock("../task.service", () => ({
  listTasks: mocks.listTasks
}));

import {
  executeIntegrationTool,
  integrationToolDefinitions
} from "../integration-tools.service";

const organizationId = "org-001";
const membershipId = "member-001";
const projectId = "project-001";

const activeMembership = {
  id: membershipId,
  organizationId
};

function execute(
  toolName: string,
  args: unknown
) {
  return executeIntegrationTool({
    organizationId,
    membershipId,
    toolName,
    arguments: args
  });
}

describe("Integration Tool Security", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.findMembership.mockResolvedValue(
      activeMembership
    );

    mocks.listTasks.mockResolvedValue([]);
  });

  it("exposes the authorized task retrieval tool", () => {
    const names = integrationToolDefinitions.map(
      (tool) => tool.name
    );

    expect(names).toContain("get_project_tasks");
  });

  it("does not expose a delete task tool", () => {
    const names = integrationToolDefinitions.map(
      (tool) => tool.name
    );

    expect(names).not.toContain("delete_task");
  });

  it("executes an authorized read-only tool", async () => {
    const tasks = [
      {
        id: "task-001",
        title: "Implement API",
        status: "TODO"
      }
    ];

    mocks.listTasks.mockResolvedValue(tasks);

    const result = await execute(
      "get_project_tasks",
      { projectId }
    );

    expect(result).toMatchObject({
      toolName: "get_project_tasks",
      success: true,
      data: tasks
    });
  });

  it("scopes task retrieval to the organization", async () => {
    await execute(
      "get_project_tasks",
      { projectId }
    );

    expect(mocks.listTasks).toHaveBeenCalledWith(
      organizationId,
      projectId,
      undefined
    );
  });

  it("validates active organization membership", async () => {
    await execute(
      "get_project_tasks",
      { projectId }
    );

    expect(
      mocks.findMembership
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: membershipId,
          organizationId,
          isActive: true
        })
      })
    );
  });

  it("rejects requests without active membership", async () => {
    mocks.findMembership.mockResolvedValue(null);

    await expect(
      execute("get_project_tasks", { projectId })
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects unknown tools", async () => {
    await expect(
      execute("unknown_tool", {})
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects unsupported destructive tools", async () => {
    await expect(
      execute("delete_project", { projectId })
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects missing project identifiers", async () => {
    await expect(
      execute("get_project_tasks", {})
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects empty project identifiers", async () => {
    await expect(
      execute("get_project_tasks", {
        projectId: ""
      })
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects invalid project identifier types", async () => {
    await expect(
      execute("get_project_tasks", {
        projectId: 123
      })
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("rejects invalid parent task identifiers", async () => {
    await expect(
      execute("get_project_tasks", {
        projectId,
        parentTaskId: 123
      })
    ).rejects.toThrow();

    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it("supports authorized subtask retrieval", async () => {
    await execute("get_project_tasks", {
      projectId,
      parentTaskId: "task-parent-001"
    });

    expect(mocks.listTasks).toHaveBeenCalledWith(
      organizationId,
      projectId,
      "task-parent-001"
    );
  });

  it("supports explicit top-level task retrieval", async () => {
    await execute("get_project_tasks", {
      projectId,
      parentTaskId: null
    });

    expect(mocks.listTasks).toHaveBeenCalledWith(
      organizationId,
      projectId,
      null
    );
  });

  it("returns empty results without fabricating tasks", async () => {
    mocks.listTasks.mockResolvedValue([]);

    const result = await execute(
      "get_project_tasks",
      { projectId }
    );

    expect(result.data).toEqual([]);
  });

  it("propagates task service failures", async () => {
    mocks.listTasks.mockRejectedValue(
      new Error("Task service unavailable")
    );

    await expect(
      execute("get_project_tasks", { projectId })
    ).rejects.toThrow("Task service unavailable");
  });

  it("propagates cross-tenant project rejection", async () => {
    mocks.listTasks.mockRejectedValue(
      new Error("Project not found")
    );

    await expect(
      execute("get_project_tasks", {
        projectId: "foreign-project"
      })
    ).rejects.toThrow("Project not found");
  });

  it("does not use an organization supplied in tool arguments", async () => {
    try {
      await execute("get_project_tasks", {
        projectId,
        organizationId: "foreign-organization"
      });
    } catch {
      // Strict argument rejection is also acceptable.
    }

    expect(mocks.listTasks).not.toHaveBeenCalledWith(
      "foreign-organization",
      expect.anything(),
      expect.anything()
    );
  });
});