import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../config/database.js";
import type { AuthenticatedUserRow } from "../types/types.auth.js";
import {
  ACCESS_TOKEN_COOKIE,
  SEEKER_ROLE,
  USER_ROLES,
  type UserRole,
} from "../types/constant.types.js";
import { AppError } from "../utils/app.error.js";
import { getRequestCookie } from "../utils/utils.authCookies.js";

export const authenticate: RequestHandler = async (req, res, next) => {
  const token = getRequestCookie(req, ACCESS_TOKEN_COOKIE);
  if (!token) {
    next(new AppError("A valid sign-in session is required", 401));
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    next(new Error("JWT_SECRET is not configured"));
    return;
  }

  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    next(new AppError("Invalid or expired access token", 401));
    return;
  }
  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string"
  ) {
    next(new AppError("Invalid access token", 401));
    return;
  }

  const [rows] = await pool.execute<AuthenticatedUserRow[]>(
    `SELECT u.id, u.email, u.role, u.is_active, u.deleted_at,
            EXISTS (
              SELECT 1 FROM auth_refresh_tokens t
              WHERE t.user_id = u.id AND t.family_id = ?
                AND t.revoked_at IS NULL AND t.expires_at > CURRENT_TIMESTAMP
            ) AS session_active
     FROM users u
     WHERE u.id = ?
     LIMIT 1`,
    [decoded.sid, decoded.sub],
  );
  const user = rows[0];
  const currentRole = USER_ROLES.find((candidate) => candidate === user?.role);
  if (!user || !user.is_active || user.deleted_at || !user.session_active || !currentRole) {
    next(new AppError("This account is unavailable", 401));
    return;
  }

  res.locals.authUser = {
    userId: String(user.id),
    email: user.email,
    role: currentRole,
  };
  next();
};

export const requireRole = (...roles: readonly UserRole[]): RequestHandler =>
  (_req, res, next) => {
    if (!roles.includes(res.locals.authUser.role)) {
      next(new AppError("You do not have permission to access this resource", 403));
      return;
    }
    next();
  };

export const requireSeeker = requireRole(SEEKER_ROLE);
export const requireEmployer = requireRole("employer");
export const requireAdmin = requireRole("admin", "superadmin");
export const requireSuperadmin = requireRole("superadmin");
