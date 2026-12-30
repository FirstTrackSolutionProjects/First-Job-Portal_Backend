import type { Request, Response } from "express";
import { processStripeWebhook } from "../services/employer/premium.service.js";

export const stripeWebhookController = async (req: Request, res: Response) => {
  res.status(200).json(await processStripeWebhook(
    req.body as Buffer,
    req.header("stripe-signature"),
  ));
};
