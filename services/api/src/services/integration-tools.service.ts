
import { z } from "zod";
import { prisma } from "../config/database";
import { listTasks } from "./task.service";

export class IntegrationToolError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "IntegrationToolError";
  }
}

// Tool input schemas
const getProjectTasksSchema = z.object({
  projectId: z.string().min(1, "Project ID is required"),
  parentTaskId: z.string().nullable().optional(),
}).strict();

// Tool definitions exposed to AI agents
export const integrationToolDefinitions = [
  {
    name: "get_project_tasks",
    description:
      "Retrieve tasks and subtasks belonging to a project in the authenticated organization.",
    parameters: {
      type: "object",
      properties: {
        projectId: {
          type: "string",
          description: "The ID of the project.",
        },
        parentTaskId: {
          type: ["string", "null"],
          description:
            "Optional parent task ID. Use null to retrieve top-level tasks.",
        },
      },
      required: ["projectId"],
      additionalProperties: false,
    },
  },
];

// Verify active organization membership
async function verifyToolAccess(
  organizationId: string,
  membershipId: string
) {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
      isActive: true,
      organization: { isActive: true },
      user: { isActive: true },
    },
    select: {
      id: true,
      organizationId: true,
    },
  });

  if (!membership) {
    throw new IntegrationToolError(
      "Active organization membership required.",
      403
    );
  }
}

// Execute an approved integration tool
export async function executeIntegrationTool(input: {
  organizationId: string;
  membershipId: string;
  toolName: string;
  arguments: unknown;
}) {
  await verifyToolAccess(
    input.organizationId,
    input.membershipId
  );

  switch (input.toolName) {
    case "get_project_tasks": {
      const parsed = getProjectTasksSchema.safeParse(
        input.arguments
      );

      if (!parsed.success) {
        throw new IntegrationToolError(
          "Invalid tool arguments: " +
            parsed.error.issues
              .map((issue) => issue.message)
              .join(", ")
        );
      }

      const tasks = await listTasks(
        input.organizationId,
        parsed.data.projectId,
        parsed.data.parentTaskId
      );

      return {
        toolName: input.toolName,
        success: true,
        data: tasks,
      };
    }

    default:
      throw new IntegrationToolError(
        `Tool "${input.toolName}" is not available.`,
        404
      );
  }
}
