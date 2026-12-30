import type { Request, Response } from "express";
import {
  loginSchema,
  resendOtpSchema,
  signupSchema,
  verifyOtpSchema,
} from "../schema/auth.schema.js";
import {
  getAuthenticatedSession,
  login,
  resendOtp,
  revokeRefreshToken,
  rotateRefreshToken,
  signup,
  verifyOtp,
} from "../services/auth/auth.service.js";
import { AppError } from "../utils/app.error.js";
import {
  clearAuthCookies,
  getRequestCookie,
  setAuthCookies,
} from "../utils/utils.authCookies.js";
import { REFRESH_TOKEN_COOKIE } from "../types/constant.types.js";

export const signupController = async (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  await signup(parsed.data);
  res.status(202).json({ message: "Verification code sent to your email" });
};

export const loginController = async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  const result = await login(parsed.data);
  setAuthCookies(res, result);
  res.status(200).json({ role: result.role });
};

export const verifyOtpController = async (req: Request, res: Response) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  const result = await verifyOtp(parsed.data);
  setAuthCookies(res, result);
  res.status(200).json({ role: result.role });
};

export const resendOtpController = async (req: Request, res: Response) => {
  const parsed = resendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  await resendOtp(parsed.data);
  res.status(202).json({ message: "Verification code sent to your email" });
};

export const currentSessionController = async (_req: Request, res: Response) => {
  const session = await getAuthenticatedSession(res.locals.authUser.userId);
  res.status(200).json(session);
};

export const refreshSessionController = async (req: Request, res: Response) => {
  const refreshToken = getRequestCookie(req, REFRESH_TOKEN_COOKIE);
  if (!refreshToken) {
    clearAuthCookies(res);
    throw new AppError("Refresh token is required. Please sign in again", 401);
  }
  try {
    const result = await rotateRefreshToken(refreshToken);
    setAuthCookies(res, result);
    res.status(204).end();
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
};

export const logoutController = async (req: Request, res: Response) => {
  const refreshToken = getRequestCookie(req, REFRESH_TOKEN_COOKIE);
  try {
    if (refreshToken) await revokeRefreshToken(refreshToken);
  } finally {
    clearAuthCookies(res);
  }
  res.status(204).end();
};
