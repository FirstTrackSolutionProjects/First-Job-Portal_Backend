import { Router } from "express";
import {
  adminActivityController,
  adminApplicationsController,
  adminCompaniesController,
  adminCompanyDetailsController,
  adminCompanyLifecycleController,
  adminCompanyReviewController,
  adminJobReviewController,
  adminJobsController,
  adminOverviewController,
  adminUserStatusController,
  adminUserDetailsController,
  adminUserResumeController,
  adminUserLifecycleController,
  adminUsersController,
  createAdminController,
} from "../controllers/admin.controller.js";
import {
  authenticate,
  requireAdmin,
  requireSuperadmin,
} from "../middlewares/auth.middleware.js";

const adminRouter = Router();

adminRouter.use(authenticate, requireAdmin);
adminRouter.get("/dashboard", adminOverviewController);
adminRouter.get("/users", adminUsersController);
adminRouter.get("/users/:userId", requireSuperadmin, adminUserDetailsController);
adminRouter.get("/users/:userId/resume", requireSuperadmin, adminUserResumeController);
adminRouter.patch("/users/:userId/lifecycle", requireSuperadmin, adminUserLifecycleController);
adminRouter.patch("/users/:userId/status", adminUserStatusController);
adminRouter.get("/companies", adminCompaniesController);
adminRouter.get("/companies/:companyId", requireSuperadmin, adminCompanyDetailsController);
adminRouter.patch("/companies/:companyId/lifecycle", requireSuperadmin, adminCompanyLifecycleController);
adminRouter.patch("/companies/:companyId/review", adminCompanyReviewController);
adminRouter.get("/jobs", adminJobsController);
adminRouter.patch("/jobs/:jobId/review", adminJobReviewController);
adminRouter.get("/applications", adminApplicationsController);
adminRouter.get("/activity", adminActivityController);
adminRouter.post("/admins", requireSuperadmin, createAdminController);

export default adminRouter;
