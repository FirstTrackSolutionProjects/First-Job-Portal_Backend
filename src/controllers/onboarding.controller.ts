import type { Request, Response } from "express";
import {
  educationSchema,
  experienceSchema,
  profileSchema,
} from "../schema/onboarding.schema.js";
import {
  getOnboardingStatus,
  saveEducation,
  saveExperience,
  saveProfile,
  saveResume,
} from "../services/onboarding/onboarding.service.js";
import { AppError } from "../utils/app.error.js";

export const getStatusController = async (_req: Request, res: Response) => {
  const status = await getOnboardingStatus(res.locals.authUser.userId);
  res.status(200).json(status);
};

export const saveProfileController = async (req: Request, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  await saveProfile(res.locals.authUser.userId, parsed.data);
  res.status(200).json({ message: "Profile saved" });
};

export const saveEducationController = async (req: Request, res: Response) => {
  const parsed = educationSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  await saveEducation(res.locals.authUser.userId, parsed.data);
  res.status(200).json({ message: "Education saved" });
};

export const saveExperienceController = async (req: Request, res: Response) => {
  const parsed = experienceSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }

  await saveExperience(res.locals.authUser.userId, parsed.data);
  res.status(200).json({ message: "Work experience saved" });
};

export const saveResumeController = async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError("Upload a PDF in the 'resume' field", 400);
  }

  await saveResume(res.locals.authUser.userId, req.file);
  res.status(200).json({ message: "Resume uploaded" });
};

