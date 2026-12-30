import type { z } from "zod";
import type {
  adminApplicationFiltersSchema,
  adminCompanyFiltersSchema,
  adminJobFiltersSchema,
} from "../schema/admin.schema.js";
import type { userFiltersSchema } from "../schema/platform.schema.js";

export type AdminJobFilters = z.infer<typeof adminJobFiltersSchema>;
export type AdminCompanyFilters = z.infer<typeof adminCompanyFiltersSchema>;
export type AdminApplicationFilters = z.infer<typeof adminApplicationFiltersSchema>;
export type AdminUserFilters = z.infer<typeof userFiltersSchema>;
