import type { RowDataPacket } from "mysql2";
import type {
  loginSchema,
  resendOtpSchema,
  signupSchema,
  verifyOtpSchema,
} from "../schema/auth.schema.js";
import type { OtpCode } from "./types.otp.js";
import type { infer as Infer } from "zod";
import type { UserRole } from "./constant.types.js";

export type SignupInput = Infer<typeof signupSchema>;
export type LoginInput = Infer<typeof loginSchema>;
export type VerifyOtpInput = Infer<typeof verifyOtpSchema> & {
  otp: OtpCode;
};
export type ResendOtpInput = Infer<typeof resendOtpSchema>;

export interface SignupUserRow extends RowDataPacket {
  id: number | string;
  is_verified: number;
  role: UserRole;
}

export interface LoginUserRow extends RowDataPacket {
  id: number | string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_verified: number;
  is_active: number;
}

export interface AuthenticatedUserRow extends RowDataPacket {
  id: number | string;
  email: string;
  role: UserRole;
  is_active: number;
  deleted_at: Date | null;
  session_active: number;
}

export interface OtpRow extends RowDataPacket {
  user_id: number | string;
  email: string;
  role: UserRole;
  is_verified: number;
  otp_hash: string | null;
  attempts: number | null;
  is_expired: number | null;
}

export interface ResendOtpRow extends RowDataPacket {
  user_id: number | string;
  is_verified: number;
  seconds_since_sent: number | null;
}

