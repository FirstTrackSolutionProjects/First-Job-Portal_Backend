import type { Request, Response } from "express";
import {
  applicationIdParamsSchema,
  applicationStatusSchema,
  candidateSearchSchema,
  companyProfileSchema,
  employerApplicationFiltersSchema,
  jobIdParamsSchema,
  jobInputSchema,
  userIdParamsSchema,
} from "../schema/platform.schema.js";
import {
  closeEmployerJob,
  getEmployerDashboard,
  getApplicantResume,
  getDiscoverableCandidateResume,
  getDiscoverableCandidateProfile,
  listDiscoverableCandidates,
  listEmployerApplications,
  listEmployerJobs,
  saveEmployerJob,
  updateEmployerCompany,
  updateEmployerApplication,
} from "../services/employer/employer.service.js";
import { parseInput } from "../utils/utils.validate.js";
import { confirmPremiumCheckout, createPremiumCheckout, getEmployerPremiumPlans, getEmployerPremiumStatus } from "../services/employer/premium.service.js";
import { premiumPlanSchema } from "../schema/platform.schema.js";

export const employerPremiumStatusController = async (_req: Request, res: Response) => {
  res.status(200).json(await getEmployerPremiumStatus(res.locals.authUser.userId));
};

export const employerPremiumPlansController = async (_req: Request, res: Response) => {
  res.status(200).json(await getEmployerPremiumPlans(res.locals.authUser.userId));
};

export const employerPremiumCheckoutController = async (req: Request, res: Response) => {
  const { plan } = parseInput(premiumPlanSchema, req.body);
  res.status(200).json(await createPremiumCheckout(res.locals.authUser.userId, `${req.protocol}://${req.get("host")}`, plan));
};

export const employerPremiumConfirmController = async (req: Request, res: Response) => {
  const sessionId = String(req.query.session_id ?? "");
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    res.status(400).json({ message: "Invalid checkout session" });
    return;
  }
  res.status(200).json(await confirmPremiumCheckout(res.locals.authUser.userId, sessionId));
};

export const employerDashboardController = async (_req: Request, res: Response) => {
  res.status(200).json(await getEmployerDashboard(res.locals.authUser.userId));
};

export const updateEmployerCompanyController = async (req: Request, res: Response) => {
  const input = parseInput(companyProfileSchema, req.body);
  res.status(200).json(await updateEmployerCompany(res.locals.authUser.userId, input));
};

export const employerJobsController = async (_req: Request, res: Response) => {
  res.status(200).json(await listEmployerJobs(res.locals.authUser.userId));
};

export const createEmployerJobController = async (req: Request, res: Response) => {
  const input = parseInput(jobInputSchema, req.body);
  res.status(201).json(await saveEmployerJob(res.locals.authUser.userId, input));
};

export const updateEmployerJobController = async (req: Request, res: Response) => {
  const { jobId } = parseInput(jobIdParamsSchema, req.params);
  const input = parseInput(jobInputSchema, req.body);
  res.status(200).json(await saveEmployerJob(res.locals.authUser.userId, input, jobId));
};

export const closeEmployerJobController = async (req: Request, res: Response) => {
  const { jobId } = parseInput(jobIdParamsSchema, req.params);
  res.status(200).json(await closeEmployerJob(res.locals.authUser.userId, jobId));
};

export const employerApplicationsController = async (req: Request, res: Response) => {
  const { status } = parseInput(employerApplicationFiltersSchema, req.query);
  res.status(200).json(
    await listEmployerApplications(
      res.locals.authUser.userId,
      status,
    ),
  );
};

export const updateEmployerApplicationController = async (req: Request, res: Response) => {
  const { applicationId } = parseInput(applicationIdParamsSchema, req.params);
  const input = parseInput(applicationStatusSchema, req.body);
  res.status(200).json(
    await updateEmployerApplication(res.locals.authUser.userId, applicationId, input),
  );
};

export const applicantResumeController = async (req: Request, res: Response) => {
  const { applicationId } = parseInput(applicationIdParamsSchema, req.params);
  const resume = await getApplicantResume(res.locals.authUser.userId, applicationId);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="applicant-${applicationId}-resume.pdf"`);
  res.status(200).send(resume);
};

export const discoverableCandidatesController = async (req: Request, res: Response) => {
  const filters = parseInput(candidateSearchSchema, req.query);
  res.status(200).json(
    await listDiscoverableCandidates(res.locals.authUser.userId, filters),
  );
};

export const discoverableCandidateResumeController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, { userId: req.params.candidateId });
  const resume = await getDiscoverableCandidateResume(res.locals.authUser.userId, userId);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="candidate-${userId}-resume.pdf"`);
  res.status(200).send(resume);
};

export const discoverableCandidateProfileController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, { userId: req.params.candidateId });
  res.status(200).json(await getDiscoverableCandidateProfile(res.locals.authUser.userId, userId));
};
