import { Router } from "express";

import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

import {
  assistantInputSchema,
  askProjectAssistant,
} from "../services/assistant.service";

import { AuthError } from "../services/auth.service";
import { IntegrationToolError } from "../services/integration-tools.service";

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(authorizeOrganization());

// Process-local concurrency protection.
const activeRequests = new Set<string>();

router.post("/ask", async (req, res, next) => {
  if (!req.membership) {
    return res.status(403).json({
      success: false,
      message: "Organization membership required.",
    });
  }

  const parsed = assistantInputSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Provide a valid project ID and question.",
    });
  }

  const requestKey = req.membership.id;

  if (
    activeRequests.has(requestKey) ||
    activeRequests.size >= 5
  ) {
    return res.status(429).json({
      success: false,
      message: "Assistant is busy. Please try again shortly.",
    });
  }

  activeRequests.add(requestKey);

  try {
    const result = await askProjectAssistant({
      organizationId: req.membership.organizationId,
      membershipId: req.membership.id,
      projectId: parsed.data.projectId,
      question: parsed.data.question,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (
      error instanceof AuthError ||
      error instanceof IntegrationToolError
    ) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  } finally {
    activeRequests.delete(requestKey);
  }
});

export default router;