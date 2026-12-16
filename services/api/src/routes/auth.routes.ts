
import { Router } from "express";
import {
  register,
  login,
  refresh,
  logout,
  me
} from "../controllers/auth.controller";
import { authenticate } from "../middleware/authenticate";

const router = Router();

// Public routes
router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);

// Protected route
router.get("/me", authenticate, me);

export default router;
