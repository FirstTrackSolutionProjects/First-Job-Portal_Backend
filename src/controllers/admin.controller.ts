import type { Request, Response } from "express";
import {
  adminApplicationFiltersSchema,
  adminCompanyFiltersSchema,
  adminJobFiltersSchema,
} from "../schema/admin.schema.js";
import {
  accountStatusSchema,
  accountLifecycleActionSchema,
  applicationIdParamsSchema,
  companyIdParamsSchema,
  companyReviewSchema,
  createAdminSchema,
  jobIdParamsSchema,
  jobReviewSchema,
  userIdParamsSchema,
  userFiltersSchema,
} from "../schema/platform.schema.js";
import {
  createAdmin,
  getAdminCompanyDetails,
  getAdminUserResume,
  getAdminUserDetails,
  getAdminOverview,
  listAdminActivity,
  listAdminApplications,
  listAdminCompanies,
  listAdminJobs,
  listAdminUsers,
  manageCompanyLifecycle,
  manageUserLifecycle,
  updateCompanyReview,
  updateJobReview,
  updateUserStatus,
} from "../services/admin/admin.service.js";
import { parseInput } from "../utils/utils.validate.js";

export const adminOverviewController = async (_req: Request, res: Response) => {
  res.status(200).json(await getAdminOverview(res.locals.authUser.role));
};

export const adminUsersController = async (req: Request, res: Response) => {
  const filters = parseInput(userFiltersSchema, req.query);
  res.status(200).json(await listAdminUsers(filters, res.locals.authUser.role));
};

export const adminUserDetailsController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, req.params);
  res.status(200).json(await getAdminUserDetails(userId));
};

export const adminUserResumeController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, req.params);
  const resume = await getAdminUserResume(userId);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="candidate-${userId}-resume.pdf"`);
  res.status(200).send(resume);
};

export const adminUserLifecycleController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, req.params);
  const action = parseInput(accountLifecycleActionSchema, req.body.action);
  res.status(200).json(await manageUserLifecycle(res.locals.authUser.userId, res.locals.authUser.role, userId, action));
};

export const adminUserStatusController = async (req: Request, res: Response) => {
  const { userId } = parseInput(userIdParamsSchema, req.params);
  const { isActive } = parseInput(accountStatusSchema, req.body);
  res.status(200).json(
    await updateUserStatus(
      res.locals.authUser.userId,
      res.locals.authUser.role,
      userId,
      isActive,
    ),
  );
};

export const adminCompaniesController = async (req: Request, res: Response) => {
  const filters = parseInput(adminCompanyFiltersSchema, req.query);
  res.status(200).json(await listAdminCompanies(filters));
};

export const adminCompanyDetailsController = async (req: Request, res: Response) => {
  const { companyId } = parseInput(companyIdParamsSchema, req.params);
  res.status(200).json(await getAdminCompanyDetails(companyId));
};

export const adminCompanyLifecycleController = async (req: Request, res: Response) => {
  const { companyId } = parseInput(companyIdParamsSchema, req.params);
  const action = parseInput(accountLifecycleActionSchema, req.body.action);
  res.status(200).json(await manageCompanyLifecycle(res.locals.authUser.userId, companyId, action));
};

export const adminCompanyReviewController = async (req: Request, res: Response) => {
  const { companyId } = parseInput(companyIdParamsSchema, req.params);
  const input = parseInput(companyReviewSchema, req.body);
  res.status(200).json(
    await updateCompanyReview(res.locals.authUser.userId, companyId, input),
  );
};

export const adminJobsController = async (req: Request, res: Response) => {
  const filters = parseInput(adminJobFiltersSchema, req.query);
  res.status(200).json(await listAdminJobs(filters));
};

export const adminJobReviewController = async (req: Request, res: Response) => {
  const { jobId } = parseInput(jobIdParamsSchema, req.params);
  const input = parseInput(jobReviewSchema, req.body);
  res.status(200).json(
    await updateJobReview(res.locals.authUser.userId, jobId, input),
  );
};

export const adminApplicationsController = async (req: Request, res: Response) => {
  const filters = parseInput(adminApplicationFiltersSchema, req.query);
  res.status(200).json(await listAdminApplications(filters));
};

export const adminActivityController = async (_req: Request, res: Response) => {
  res.status(200).json(await listAdminActivity());
};

export const createAdminController = async (req: Request, res: Response) => {
  const input = parseInput(createAdminSchema, req.body);
  res.status(201).json(await createAdmin(res.locals.authUser.userId, input));
};
