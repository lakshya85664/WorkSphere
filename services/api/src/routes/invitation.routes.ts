
import { Router } from "express";

import { acceptInvitation } from "../controllers/team.controller";
import { authenticate } from "../middleware/authenticate";

const router = Router();

router.post("/accept", authenticate, acceptInvitation);

export default router;
