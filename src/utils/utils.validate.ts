import type { z } from "zod";
import { AppError } from "./app.error.js";

export const parseInput = <Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.infer<Schema> => {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(parsed.error.issues.map((issue) => issue.message).join(", "), 400);
  }
  return parsed.data;
};
