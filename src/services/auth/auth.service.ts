import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import bcrypt from "bcrypt";
import { pool } from "../../config/database.js";
import type {
  LoginInput,
  LoginUserRow,
  OtpRow,
  ResendOtpInput,
  ResendOtpRow,
  SignupInput,
  SignupUserRow,
  VerifyOtpInput,
} from "../../types/types.auth.js";
import {
  EMPLOYER_ROLE,
  REFRESH_TOKEN_TTL_SECONDS,
  type UserRole,
} from "../../types/constant.types.js";
import { AppError } from "../../utils/app.error.js";
import { generateOtp, hashOtp, isOtpValid } from "../../utils/utils.otp.js";
import generateTokens from "../../utils/utils.generateTokens.js";
import hashPassword from "../../utils/utils.hashPassword.js";
import { sendOtpEmail } from "../../utils/utils.sendEmail.js";

export const signup = async ({ email, password, role, companyName }: SignupInput) => {
  const passwordHash = await hashPassword(password);
  const otp = generateOtp();
  const otpHash = hashOtp(otp);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [existingUsers] = await connection.execute<SignupUserRow[]>(
      "SELECT id, is_verified, role FROM users WHERE email = ? FOR UPDATE",
      [email],
    );

    let userId: number | string;
    if (existingUsers[0]) {
      if (existingUsers[0].is_verified) {
        throw new AppError("An account with this email already exists", 409);
      }
      throw new AppError("Account verification is pending; request a new code", 409);
    } else {
      const [result] = await connection.execute<ResultSetHeader>(
        "INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)",
        [email, passwordHash, role],
      );
      userId = result.insertId;
      if (role === EMPLOYER_ROLE && companyName) {
        const [companyResult] = await connection.execute<ResultSetHeader>(
          "INSERT INTO companies (name) VALUES (?)",
          [companyName],
        );
        await connection.execute(
          "INSERT INTO company_users (company_id, user_id, membership_role) VALUES (?, ?, 'owner')",
          [companyResult.insertId, userId],
        );
      }
    }

    await connection.execute(
      `INSERT INTO user_otps (user_id, otp_hash, expires_at, attempts)
       VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 10 MINUTE), 0)
       ON DUPLICATE KEY UPDATE
         otp_hash = VALUES(otp_hash),
         expires_at = VALUES(expires_at),
         attempts = 0`,
      [userId, otpHash],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await sendOtpEmail(email, otp);
};

type AuthSessionTokens = {
  accessToken: string;
  refreshToken: string;
  role: UserRole;
};

const hashRefreshToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const createAuthSession = async (
  userId: number | string,
  email: string,
  role: UserRole,
): Promise<AuthSessionTokens> => {
  const refreshToken = randomBytes(32).toString("base64url");
  const tokenHash = hashRefreshToken(refreshToken);
  const familyId = randomUUID();
  await pool.execute(
    `INSERT INTO auth_refresh_tokens (user_id, family_id, token_hash, expires_at)
     VALUES (?, ?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ${REFRESH_TOKEN_TTL_SECONDS} SECOND))`,
    [userId, familyId, tokenHash],
  );
  return {
    accessToken: generateTokens({ userId, email, role, sessionId: familyId }),
    refreshToken,
    role,
  };
};

export const login = async ({ email, password }: LoginInput) => {
  const [rows] = await pool.execute<LoginUserRow[]>(
    `SELECT id, email, password_hash, role, is_verified, is_active
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError("Email or password is incorrect", 401);
  }
  if (!user.is_verified) {
    throw new AppError("Verify your email address before signing in", 403);
  }
  if (!user.is_active) {
    throw new AppError("This account is currently inactive", 403);
  }
  await pool.execute("UPDATE users SET last_active_at = CURRENT_TIMESTAMP WHERE id = ?", [user.id]);
  return createAuthSession(user.id, user.email, user.role);
};

export const rotateRefreshToken = async (refreshToken: string): Promise<AuthSessionTokens> => {
  const tokenHash = hashRefreshToken(refreshToken);
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    await connection.beginTransaction();
    transactionOpen = true;
    const [rows] = await connection.execute<Array<{
      id: number;
      user_id: number | string;
      family_id: string;
      token_hash: string;
      replaced_by_hash: string | null;
      revoked_at: Date | null;
      is_expired: number;
      is_active: number;
      email: string;
      role: UserRole;
    } & RowDataPacket>>(
      `SELECT t.id, t.user_id, t.family_id, t.token_hash, t.replaced_by_hash,
              t.revoked_at, (t.expires_at <= CURRENT_TIMESTAMP) AS is_expired,
              u.is_active, u.email, u.role
       FROM auth_refresh_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?
       FOR UPDATE`,
      [tokenHash],
    );
    const current = rows[0];
    if (!current) {
      throw new AppError("Refresh token is invalid or expired", 401);
    }

    if (current.revoked_at || current.is_expired || !current.is_active) {
      await connection.execute(
        `UPDATE auth_refresh_tokens
         SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE family_id = ?`,
        [current.family_id],
      );
      await connection.commit();
      transactionOpen = false;
      throw new AppError(
        current.revoked_at
          ? "Refresh token reuse detected. Please sign in again"
          : "Refresh token is invalid or expired",
        401,
      );
    }

    const nextRefreshToken = randomBytes(32).toString("base64url");
    const nextTokenHash = hashRefreshToken(nextRefreshToken);
    const accessToken = generateTokens({
      userId: current.user_id,
      email: current.email,
      role: current.role,
      sessionId: current.family_id,
    });
    await connection.execute(
      `INSERT INTO auth_refresh_tokens (user_id, family_id, token_hash, expires_at)
       VALUES (?, ?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ${REFRESH_TOKEN_TTL_SECONDS} SECOND))`,
      [current.user_id, current.family_id, nextTokenHash],
    );
    await connection.execute(
      `UPDATE auth_refresh_tokens
       SET revoked_at = CURRENT_TIMESTAMP, replaced_by_hash = ?
       WHERE id = ? AND revoked_at IS NULL`,
      [nextTokenHash, current.id],
    );
    await connection.commit();
    transactionOpen = false;
    return {
      accessToken,
      refreshToken: nextRefreshToken,
      role: current.role,
    };
  } catch (error) {
    if (transactionOpen) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const revokeRefreshToken = async (refreshToken: string) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ family_id: string } & RowDataPacket>>(
      "SELECT family_id FROM auth_refresh_tokens WHERE token_hash = ? FOR UPDATE",
      [hashRefreshToken(refreshToken)],
    );
    if (rows[0]) {
      await connection.execute(
        `UPDATE auth_refresh_tokens
         SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE family_id = ?`,
        [rows[0].family_id],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const getAuthenticatedSession = async (userId: string) => {
  const [rows] = await pool.execute<Array<{
    id: number | string;
    email: string;
    role: UserRole;
    full_name: string | null;
  } & import("mysql2").RowDataPacket>>(
    "SELECT id, email, role, full_name FROM users WHERE id = ? AND is_active = TRUE LIMIT 1",
    [userId],
  );
  const user = rows[0];
  if (!user) {
    throw new AppError("This account is unavailable", 401);
  }
  return {
    userId: String(user.id),
    email: user.email,
    role: user.role,
    fullName: user.full_name,
  };
};

export const resendOtp = async ({ email }: ResendOtpInput) => {
  const otp = generateOtp();
  const otpHash = hashOtp(otp);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<ResendOtpRow[]>(
      `SELECT u.id AS user_id, u.is_verified,
              TIMESTAMPDIFF(SECOND, o.last_sent_at, CURRENT_TIMESTAMP) AS seconds_since_sent
       FROM users u
       LEFT JOIN user_otps o ON o.user_id = u.id
       WHERE u.email = ?
       FOR UPDATE`,
      [email],
    );
    const row = rows[0];
    if (!row || row.is_verified || row.seconds_since_sent === null) {
      throw new AppError("No pending verification was found", 400);
    }
    if (row.seconds_since_sent < 60) {
      throw new AppError("Wait 60 seconds before requesting another code", 429);
    }

    await connection.execute(
      `UPDATE user_otps
       SET otp_hash = ?,
           expires_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 10 MINUTE),
           attempts = 0,
           last_sent_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`,
      [otpHash, row.user_id],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await sendOtpEmail(email, otp);
};

export const verifyOtp = async ({ email, otp }: VerifyOtpInput) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    await connection.beginTransaction();
    transactionOpen = true;
    const [rows] = await connection.execute<OtpRow[]>(
      `SELECT u.id AS user_id, u.email, u.role, u.is_verified,
              o.otp_hash, o.attempts,
              (o.expires_at <= CURRENT_TIMESTAMP) AS is_expired
       FROM users u
       LEFT JOIN user_otps o ON o.user_id = u.id
       WHERE u.email = ?
       FOR UPDATE`,
      [email],
    );
    const row = rows[0];
    if (!row || row.is_verified || !row.otp_hash || row.is_expired === null) {
      throw new AppError("Invalid or expired verification code", 400);
    }

    if (row.is_expired) {
      await connection.execute("DELETE FROM user_otps WHERE user_id = ?", [row.user_id]);
      await connection.commit();
      transactionOpen = false;
      throw new AppError("Invalid or expired verification code", 400);
    }

    if ((row.attempts ?? 0) >= 5) {
      await connection.commit();
      transactionOpen = false;
      throw new AppError("Too many incorrect verification attempts", 429);
    }

    if (!isOtpValid(otp, row.otp_hash)) {
      await connection.execute(
        "UPDATE user_otps SET attempts = attempts + 1 WHERE user_id = ?",
        [row.user_id],
      );
      await connection.commit();
      transactionOpen = false;
      throw new AppError("Invalid or expired verification code", 400);
    }

    await connection.execute(
      "UPDATE users SET is_verified = TRUE WHERE id = ?",
      [row.user_id],
    );
    await connection.execute("DELETE FROM user_otps WHERE user_id = ?", [row.user_id]);
    await connection.commit();
    transactionOpen = false;
    return createAuthSession(row.user_id, row.email, row.role);
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
};