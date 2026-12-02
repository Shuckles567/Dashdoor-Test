import express from "express";
import { login, logout, signup, refreshToken, getProfile } from "../controllers/auth.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { rateLimit } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.post("/signup", rateLimit({ prefix: "signup", max: 8, windowSeconds: 15 * 60 }), signup);
router.post("/login", rateLimit({ prefix: "login", max: 12, windowSeconds: 15 * 60 }), login);
router.post("/logout", logout);
router.post("/refresh-token", rateLimit({ prefix: "refresh", max: 30, windowSeconds: 15 * 60 }), refreshToken);
router.get("/profile", protectRoute, getProfile);

export default router;
