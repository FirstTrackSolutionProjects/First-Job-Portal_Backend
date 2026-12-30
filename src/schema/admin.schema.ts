import { z } from "zod";
import { APPLICATION_STATUSES, COMPANY_STATUSES, JOB_STATUSES } from "../types/constant.types.js";
import { jobFiltersSchema, userFiltersSchema } from "./platform.schema.js";

export const adminJobFiltersSchema = jobFiltersSchema.extend({
  status: z.enum(JOB_STATUSES).optional(),
});

export const adminCompanyFiltersSchema = z.object({
  status: z.enum(COMPANY_STATUSES).optional(),
  lifecycle: z.enum(["active", "inactive", "deleted"]).optional(),
  search: z.string().trim().max(120).optional(),
});

export const adminApplicationFiltersSchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export { userFiltersSchema };
