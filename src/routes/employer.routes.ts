import { Router } from "express";
import {
  closeEmployerJobController,
  createEmployerJobController,
  discoverableCandidateResumeController,
  discoverableCandidateProfileController,
  discoverableCandidatesController,
  employerApplicationsController,
  employerDashboardController,
  applicantResumeController,
  employerJobsController,
  updateEmployerApplicationController,
  updateEmployerJobController,
  employerPremiumCheckoutController,
  employerPremiumStatusController,
  employerPremiumPlansController,
  employerPremiumConfirmController,
  updateEmployerCompanyController,
} from "../controllers/employer.controller.js";
import { authenticate, requireEmployer } from "../middlewares/auth.middleware.js";

const employerRouter = Router();

employerRouter.use(authenticate, requireEmployer);
employerRouter.get("/dashboard", employerDashboardController);
employerRouter.get("/premium", employerPremiumStatusController);
employerRouter.get("/premium/plans", employerPremiumPlansController);
employerRouter.get("/premium/confirm", employerPremiumConfirmController);
employerRouter.post("/premium/checkout", employerPremiumCheckoutController);
employerRouter.put("/company", updateEmployerCompanyController);
employerRouter.get("/jobs", employerJobsController);
employerRouter.post("/jobs", createEmployerJobController);
employerRouter.put("/jobs/:jobId", updateEmployerJobController);
employerRouter.post("/jobs/:jobId/close", closeEmployerJobController);
employerRouter.get("/applications", employerApplicationsController);
employerRouter.get("/applications/:applicationId/resume", applicantResumeController);
employerRouter.patch("/applications/:applicationId", updateEmployerApplicationController);
employerRouter.get("/candidates", discoverableCandidatesController);
employerRouter.get("/candidates/:candidateId", discoverableCandidateProfileController);
employerRouter.get("/candidates/:candidateId/resume", discoverableCandidateResumeController);

export default employerRouter;
