import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { OTP_DIGIT_COUNT } from "../types/constant.types.js";
import type { OtpCode } from "../types/types.otp.js";

export const generateOtp = (length = OTP_DIGIT_COUNT): OtpCode => {
  if (!Number.isInteger(length) || length < 1 || length > 9) {
    throw new RangeError("OTP length must be between 1 and 9 digits");
  }
  return randomInt(0, 10 ** length).toString().padStart(length, "0");
};

export const hashOtp = (otp: OtpCode): string => {
  const secret = process.env.OTP_SECRET;
  if (!secret) {
    throw new Error("OTP_SECRET is not configured");
  }
  return createHmac("sha256", secret).update(otp).digest("hex");
};

export const isOtpValid = (otp: OtpCode, expectedHash: string): boolean => {
  const expected = Buffer.from(expectedHash, "hex");
  const actual = Buffer.from(hashOtp(otp), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};
