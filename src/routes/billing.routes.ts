import { Router } from "express";
import { stripeWebhookController } from "../controllers/billing.controller.js";

const billingRouter = Router();
billingRouter.post("/stripe/webhook", stripeWebhookController);
export default billingRouter;
