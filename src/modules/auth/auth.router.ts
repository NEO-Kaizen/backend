import express from "express";
const authRoutes = express.Router();

import { authenticate, changePassword, logout, me, touchSession } from "./auth.controller.ts";
import { authMiddleware, nonRenewingAuthMiddleware } from "../../shared/middleware/auth.ts";

authRoutes.post("/login", authenticate);
authRoutes.post("/logout", logout);
authRoutes.get("/me", nonRenewingAuthMiddleware, me);
authRoutes.post("/session/touch", authMiddleware, touchSession);
authRoutes.put("/change-password", authMiddleware, changePassword);

export default authRoutes;
