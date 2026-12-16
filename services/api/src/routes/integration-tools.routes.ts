
import { Router } from "express";
import {
  listTools,
  executeTool,
} from "../controllers/integration-tools.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(authorizeOrganization());

router.get("/", listTools);
router.post("/execute", executeTool);

export default router;
