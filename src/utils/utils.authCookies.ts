import type { Request, Response, CookieOptions } from "express";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
} from "../types/constant.types.js";

const secureCookies = process.env.NODE_ENV === "production";

const cookieOptions = (path: string, maxAge: number): CookieOptions => ({
  httpOnly: true,
  secure: secureCookies,
  sameSite: "lax",
  path,
  maxAge,
});

export const setAuthCookies = (
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
) => {
  res.cookie(
    ACCESS_TOKEN_COOKIE,
    tokens.accessToken,
    cookieOptions("/api", ACCESS_TOKEN_TTL_SECONDS * 1000),
  );
  res.cookie(
    REFRESH_TOKEN_COOKIE,
    tokens.refreshToken,
    cookieOptions("/api/auth", REFRESH_TOKEN_TTL_SECONDS * 1000),
  );
};

export const clearAuthCookies = (res: Response) => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions("/api", 0));
  res.clearCookie(REFRESH_TOKEN_COOKIE, cookieOptions("/api/auth", 0));
};

export const getRequestCookie = (req: Request, name: string): string | undefined => {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
};
