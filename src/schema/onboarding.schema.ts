import z from "zod";
import { SCORE_TYPES } from "../types/constant.types.js";

export const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
});

export const educationSchema = z.object({
  highestQualification: z.string().trim().min(1).max(100),
  institutionName: z.string().trim().min(1).max(200),
  academicScore: z.number().min(0).max(1000),
  scoreType: z.enum(SCORE_TYPES),
}).superRefine((education, context) => {
  if (education.scoreType === "percentage" && education.academicScore > 100) {
    context.addIssue({
      code: "custom",
      path: ["academicScore"],
      message: "Percentage cannot be greater than 100",
    });
  }
  if (education.scoreType === "cgpa" && education.academicScore > 10) {
    context.addIssue({
      code: "custom",
      path: ["academicScore"],
      message: "CGPA cannot be greater than 10",
    });
  }
});

const experienceDetailsSchema = z.object({
  hasWorkExperience: z.literal(true),
  companyName: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(150),
  stipend: z.number().min(0).max(999999999).optional(),
  responsibilities: z.string().trim().min(1).max(5000),
});

export const experienceSchema = z.discriminatedUnion("hasWorkExperience", [
  z.object({ hasWorkExperience: z.literal(false) }),
  experienceDetailsSchema,
]);

export const resumeDiscoverySchema = z.object({
  discoverable: z.boolean(),
});
