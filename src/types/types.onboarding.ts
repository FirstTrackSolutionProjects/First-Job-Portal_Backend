import type { RowDataPacket } from "mysql2";
import type {
  educationSchema,
  experienceSchema,
  profileSchema,
} from "../schema/onboarding.schema.js";
import type { infer as Infer } from "zod";
import type { OnboardingStep, ScoreType } from "./constant.types.js";

export type ProfileInput = Infer<typeof profileSchema>;
export type EducationInput = Infer<typeof educationSchema>;
export type ExperienceInput = Infer<typeof experienceSchema>;

export interface OnboardingStatusRow extends RowDataPacket {
  full_name: string | null;
  highest_qualification: string | null;
  institution_name: string | null;
  academic_score: number | string | null;
  score_type: ScoreType | null;
  has_work_experience: number | null;
  company_name: string | null;
  job_title: string | null;
  stipend: number | string | null;
  responsibilities: string | null;
  resume_storage_key: string | null;
  resume_discoverable: number | boolean | null;
}

export interface OnboardingStatus {
  fullName: string | null;
  education: {
    highestQualification: string;
    institutionName: string;
    academicScore: number;
    scoreType: ScoreType;
  } | null;
  hasWorkExperience: boolean | null;
  experience: {
    companyName: string;
    role: string;
    stipend: number | null;
    responsibilities: string;
  } | null;
  resumeUploaded: boolean;
  resumeDiscoverable: boolean;
  nextStep: OnboardingStep;
}
