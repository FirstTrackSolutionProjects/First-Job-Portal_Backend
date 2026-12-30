import { z } from "zod";
import {
  APPLICATION_STATUSES,
  COMPANY_REVIEW_STATUSES,
  EMPLOYER_APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  JOB_REVIEW_STATUSES,
  PASSWORD_MAX_BYTES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  WORK_MODES,
} from "../types/constant.types.js";

const idSchema = z.coerce.number().int().positive();

export const jobFiltersSchema = z.object({
  search: z.string().trim().max(120).optional(),
  location: z.string().trim().max(200).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(WORK_MODES).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export const jobInputSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(30).max(20000),
  location: z.string().trim().min(2).max(200),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  workMode: z.enum(WORK_MODES),
  experienceMin: z.number().min(0).max(60),
  experienceMax: z.number().min(0).max(60).nullable(),
  salaryMin: z.number().int().min(0).nullable(),
  salaryMax: z.number().int().min(0).nullable(),
  status: z.enum(["draft", "pending"]),
}).superRefine((job, context) => {
  if (job.experienceMax !== null && job.experienceMax < job.experienceMin) {
    context.addIssue({ code: "custom", path: ["experienceMax"], message: "Maximum experience must be at least the minimum" });
  }
  if (job.salaryMin !== null && job.salaryMax !== null && job.salaryMax < job.salaryMin) {
    context.addIssue({ code: "custom", path: ["salaryMax"], message: "Maximum salary must be at least the minimum" });
  }
});

export const jobIdParamsSchema = z.object({ jobId: idSchema });
export const userIdParamsSchema = z.object({ userId: idSchema });
export const companyIdParamsSchema = z.object({ companyId: idSchema });
export const applicationIdParamsSchema = z.object({ applicationId: idSchema });

export const applyJobSchema = z.object({
  coverLetter: z.string().trim().max(5000).optional(),
});

export const applicationStatusSchema = z.object({
  status: z.enum(EMPLOYER_APPLICATION_STATUSES),
  employerNote: z.string().trim().max(2000).optional(),
});

export const employerApplicationFiltersSchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
});

export const candidateSearchSchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export const companyProfileSchema = z.object({
  name: z.string().trim().min(2).max(200),
  website: z.string().trim().max(255).url().or(z.literal("")).optional(),
  industry: z.string().trim().max(120).optional(),
  description: z.string().trim().max(5000).optional(),
  location: z.string().trim().max(200).optional(),
});

export const companyReviewSchema = z.object({
  status: z.enum(COMPANY_REVIEW_STATUSES),
  reviewNote: z.string().trim().max(1000).optional(),
});

export const jobReviewSchema = z.object({
  status: z.enum(JOB_REVIEW_STATUSES),
  reviewNote: z.string().trim().max(1000).optional(),
});

export const accountStatusSchema = z.object({
  isActive: z.boolean(),
});

export const accountLifecycleActionSchema = z.enum(["activate", "deactivate", "soft-delete", "restore"]);
export const premiumPlanSchema = z.object({ plan: z.enum(["monthly", "yearly"]) });

export const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string()
    .min(PASSWORD_MIN_LENGTH)
    .max(PASSWORD_MAX_LENGTH)
    .refine((value) => Buffer.byteLength(value, "utf8") <= PASSWORD_MAX_BYTES, "Password is too long"),
});

export const userFiltersSchema = z.object({
  role: z.enum(["seeker", "employer", "admin", "superadmin"]).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["active", "inactive", "deleted"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export type JobFiltersInput = z.infer<typeof jobFiltersSchema>;
export type JobInput = z.infer<typeof jobInputSchema>;
export type ApplyJobInput = z.infer<typeof applyJobSchema>;
export type ApplicationStatusInput = z.infer<typeof applicationStatusSchema>;
export type CandidateSearchInput = z.infer<typeof candidateSearchSchema>;
export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;
export type CompanyReviewInput = z.infer<typeof companyReviewSchema>;
export type JobReviewInput = z.infer<typeof jobReviewSchema>;
export type CreateAdminInput = z.infer<typeof createAdminSchema>;
export type UserFiltersInput = z.infer<typeof userFiltersSchema>;
