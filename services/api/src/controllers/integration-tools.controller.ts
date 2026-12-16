
import { Request, Response } from "express";
import {
  executeIntegrationTool,
  integrationToolDefinitions,
  IntegrationToolError,
} from "../services/integration-tools.service";

export async function listTools(req: Request, res: Response) {
  if (!req.membership) {
    return res.status(403).json({
      success: false,
      message: "Organization membership required.",
    });
  }

  return res.status(200).json({
    success: true,
    data: integrationToolDefinitions,
  });
}

export async function executeTool(req: Request, res: Response) {
  try {
    if (!req.membership) {
      return res.status(403).json({
        success: false,
        message: "Organization membership required.",
      });
    }

    const result = await executeIntegrationTool({
      organizationId: req.membership.organizationId,
      membershipId: req.membership.id,
      toolName: req.body.toolName,
      arguments: req.body.arguments,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof IntegrationToolError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Integration tool execution error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to execute integration tool.",
    });
  }
}
