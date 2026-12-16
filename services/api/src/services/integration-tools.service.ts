import { z } from "zod";

import { prisma } from "../config/database";
import { listTasks } from "./task.service";

import {
  toolExecutionsTotal,
  toolExecutionDuration,
} from "../observability/metrics";

import {
  logger,
} from "../observability/logger";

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
  projectId: z.string().min(
    1,
    "Project ID is required"
  ),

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
  const membership =
    await prisma.membership.findFirst({
      where: {
        id: membershipId,
        organizationId,
        isActive: true,

        organization: {
          isActive: true,
        },

        user: {
          isActive: true,
        },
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

type ExecuteToolInput = {
  organizationId: string;
  membershipId: string;
  toolName: string;
  arguments: unknown;
};

// Internal authorized tool execution
async function executeIntegrationToolInternal(
  input: ExecuteToolInput
) {
  await verifyToolAccess(
    input.organizationId,
    input.membershipId
  );

  switch (input.toolName) {
    case "get_project_tasks": {
      const parsed =
        getProjectTasksSchema.safeParse(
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

// Public tool execution with observability
export async function executeIntegrationTool(
  input: ExecuteToolInput
) {
  const startedAt = process.hrtime.bigint();

  let outcome = "failed";

  const approvedToolName =
    integrationToolDefinitions.some(
      (tool) => tool.name === input.toolName
    )
      ? input.toolName
      : "unknown";

  try {
    const result =
      await executeIntegrationToolInternal(input);

    outcome = "success";

    return result;
  } catch (error) {
    if (error instanceof IntegrationToolError) {
      outcome =
        error.statusCode === 403
          ? "denied"
          : "rejected";
    }

    throw error;
  } finally {
    const durationSeconds =
      Number(
        process.hrtime.bigint() - startedAt
      ) / 1e9;

    toolExecutionsTotal.inc({
      outcome,
    });

    toolExecutionDuration.observe(
      {
        outcome,
      },
      durationSeconds
    );

    const details = {
      toolName: approvedToolName,
      outcome,
      durationMs: Math.round(
        durationSeconds * 1000
      ),
    };

    if (outcome === "success") {
      logger.info(
        details,
        "Integration tool executed successfully"
      );
    } else {
      logger.warn(
        details,
        "Integration tool execution unsuccessful"
      );
    }
  }
}