import type { Request, Response } from "express";
import {
  applicationIdParamsSchema,
  applyJobSchema,
  jobIdParamsSchema,
} from "../schema/platform.schema.js";
import { resumeDiscoverySchema } from "../schema/onboarding.schema.js";
import {
  applyForJob,
  getSeekerDashboard,
  listMyApplications,
  withdrawApplication,
} from "../services/seeker/seeker.service.js";
import { setResumeDiscoverability } from "../services/onboarding/onboarding.service.js";
import { parseInput } from "../utils/utils.validate.js";

export const seekerDashboardController = async (_req: Request, res: Response) => {
  res.status(200).json(await getSeekerDashboard(res.locals.authUser.userId));
};

export const seekerApplicationsController = async (_req: Request, res: Response) => {
  res.status(200).json(await listMyApplications(res.locals.authUser.userId));
};

export const applyForJobController = async (req: Request, res: Response) => {
  const { jobId } = parseInput(jobIdParamsSchema, req.params);
  const input = parseInput(applyJobSchema, req.body);
  res.status(201).json(
    await applyForJob(res.locals.authUser.userId, jobId, input.coverLetter),
  );
};

export const withdrawApplicationController = async (req: Request, res: Response) => {
  const { applicationId } = parseInput(applicationIdParamsSchema, req.params);
  res.status(200).json(
    await withdrawApplication(res.locals.authUser.userId, applicationId),
  );
};

export const resumeDiscoveryController = async (req: Request, res: Response) => {
  const input = parseInput(resumeDiscoverySchema, req.body);
  res.status(200).json(
    await setResumeDiscoverability(res.locals.authUser.userId, input.discoverable),
  );
};
