import z from "zod";
import { emailSchema, passwordSchema } from "./constants/constants.js";
import {
  EMPLOYER_ROLE,
  OTP_DIGIT_COUNT,
  PASSWORD_MAX_BYTES,
  PASSWORD_MAX_LENGTH,
  PUBLIC_SIGNUP_ROLES,
  SEEKER_ROLE,
} from "../types/constant.types.js";

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(PUBLIC_SIGNUP_ROLES).default(SEEKER_ROLE),
  companyName: z.string().trim().min(2).max(200).optional(),
}).superRefine((input, context) => {
  if (input.role === EMPLOYER_ROLE && !input.companyName) {
    context.addIssue({
      code: "custom",
      path: ["companyName"],
      message: "Company name is required for employer registration",
    });
  }
});

export const verifyOtpSchema = z.object({
    email: emailSchema,
    otp: z.string().length(OTP_DIGIT_COUNT, `Enter the ${OTP_DIGIT_COUNT}-digit verification code`)
      .regex(new RegExp(`^\\d{${OTP_DIGIT_COUNT}}$`), `Enter the ${OTP_DIGIT_COUNT}-digit verification code`)
});

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, "Password is required")
      .max(PASSWORD_MAX_LENGTH, `Password must not be greater than ${PASSWORD_MAX_LENGTH} characters`)
      .refine((value) => Buffer.byteLength(value, "utf8") <= PASSWORD_MAX_BYTES, "Password is too long")
});

export const resendOtpSchema = z.object({
    email: emailSchema
});