import type { Request, Response } from "express";
import { jobFiltersSchema, jobIdParamsSchema } from "../schema/platform.schema.js";
import {
  getMarketplaceOverview,
  getPublishedJob,
  listPublishedJobs,
} from "../services/seeker/seeker.service.js";
import { parseInput } from "../utils/utils.validate.js";

export const listJobsController = async (req: Request, res: Response) => {
  const filters = parseInput(jobFiltersSchema, req.query);
  res.status(200).json(await listPublishedJobs(filters));
};

export const marketplaceOverviewController = async (_req: Request, res: Response) => {
  res.status(200).json(await getMarketplaceOverview());
};

export const getJobController = async (req: Request, res: Response) => {
  const { jobId } = parseInput(jobIdParamsSchema, req.params);
  res.status(200).json(await getPublishedJob(jobId));
};
