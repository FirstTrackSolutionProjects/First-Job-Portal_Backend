import { Router } from "express";
import {
  getJobController,
  listJobsController,
  marketplaceOverviewController,
} from "../controllers/jobs.controller.js";

const jobsRouter = Router();

jobsRouter.get("/", listJobsController);
jobsRouter.get("/overview", marketplaceOverviewController);
jobsRouter.get("/:jobId", getJobController);

export default jobsRouter;
