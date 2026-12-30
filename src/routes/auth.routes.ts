import { Router } from "express";
import {
  loginController,
  currentSessionController,
  logoutController,
  refreshSessionController,
  resendOtpController,
  signupController,
  verifyOtpController,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const authRouter = Router();

authRouter.post("/login", loginController);
authRouter.post("/refresh", refreshSessionController);
authRouter.post("/logout", logoutController);
authRouter.post("/signup", signupController);
authRouter.post("/verify-otp", verifyOtpController);
authRouter.post("/resend-otp", resendOtpController);
authRouter.get("/me", authenticate, currentSessionController);

export default authRouter;
