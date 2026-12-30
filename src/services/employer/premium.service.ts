import { createHmac, timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "../../config/database.js";
import { AppError } from "../../utils/app.error.js";
import { requireApprovedEmployerCompany } from "./employer.service.js";

const stripeSecret = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new AppError("Premium checkout is being prepared. Please try again later.", 503);
  const mode = process.env.STRIPE_MODE ?? "test";
  if ((mode === "test" && !key.startsWith("sk_test_")) || (mode === "live" && !key.startsWith("sk_live_"))) {
    throw new AppError(`STRIPE_SECRET_KEY must be a Stripe ${mode}-mode secret key.`, 503);
  }
  return key;
};

const stripeRequest = async <T>(endpoint: string, options?: RequestInit): Promise<T> => {
  const response = await fetch(`https://api.stripe.com/v1/${endpoint}`, {
    ...options,
    headers: { Authorization: `Bearer ${stripeSecret()}`, ...(options?.headers ?? {}) },
  });
  const payload = await response.json() as T & { error?: { message?: string } };
  if (!response.ok) throw new AppError(payload.error?.message ?? "Stripe request failed", 502);
  return payload;
};

export const getEmployerPremiumStatus = async (userId: string) => {
  const company = await requireApprovedEmployerCompany(userId);
  const [rows] = await pool.execute<Array<{
    status: string; current_period_end: Date | null;
  } & RowDataPacket>>(
    `SELECT status, current_period_end FROM employer_subscriptions
     WHERE company_id = ? ORDER BY updated_at DESC LIMIT 1`,
    [company.company_id],
  );
  const subscription = rows[0];
  const active = !!subscription && ["active", "trialing"].includes(subscription.status) &&
    (!subscription.current_period_end || new Date(subscription.current_period_end).getTime() > Date.now());
  return {
    active,
    status: active ? subscription?.status : "inactive",
    currentPeriodEnd: active && subscription?.current_period_end
      ? new Date(subscription.current_period_end).toISOString() : null,
  };
};

export const requireEmployerPremium = async (userId: string) => {
  const status = await getEmployerPremiumStatus(userId);
  if (!status.active) throw new AppError("An active Premium employer subscription is required to access candidate discovery.", 402);
};

export const getEmployerPremiumPlans = async (userId: string) => {
  await requireApprovedEmployerCompany(userId);
  const secret = process.env.STRIPE_SECRET_KEY ?? "";
  const mode = process.env.STRIPE_MODE ?? "test";
  const secretAvailable = mode === "live" ? secret.startsWith("sk_live_") : secret.startsWith("sk_test_");
  const monthlyPriceId = process.env.STRIPE_PREMIUM_MONTHLY_PRICE_ID ?? process.env.STRIPE_PREMIUM_PRICE_ID;
  const yearlyPriceId = process.env.STRIPE_PREMIUM_YEARLY_PRICE_ID;
  return [
    {
      id: "monthly" as const,
      title: "Monthly",
      cadence: "Billed monthly · cancel anytime",
      priceLabel: process.env.STRIPE_PREMIUM_MONTHLY_DISPLAY ?? "Price shown securely at checkout",
      available: Boolean(monthlyPriceId?.startsWith("price_") && secretAvailable),
    },
    {
      id: "yearly" as const,
      title: "Yearly",
      cadence: "Billed annually · best for ongoing hiring",
      priceLabel: process.env.STRIPE_PREMIUM_YEARLY_DISPLAY ?? "Price shown securely at checkout",
      available: Boolean(yearlyPriceId?.startsWith("price_") && secretAvailable),
    },
  ];
};

export const createPremiumCheckout = async (userId: string, origin: string, plan: "monthly" | "yearly") => {
  const company = await requireApprovedEmployerCompany(userId);
  const priceId = plan === "monthly"
    ? process.env.STRIPE_PREMIUM_MONTHLY_PRICE_ID ?? process.env.STRIPE_PREMIUM_PRICE_ID
    : process.env.STRIPE_PREMIUM_YEARLY_PRICE_ID;
  if (!priceId) throw new AppError(`The ${plan} Premium plan is not configured yet.`, 503);
  const siteUrl = process.env.FRONTEND_ORIGIN ?? origin;
  const params = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    "client_reference_id": String(company.company_id),
    "metadata[company_id]": String(company.company_id),
    "subscription_data[metadata][company_id]": String(company.company_id),
    "metadata[plan]": plan,
    "subscription_data[metadata][plan]": plan,
    success_url: `${siteUrl}/employer/premium?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/employer/premium?checkout=cancelled`,
  });
  const session = await stripeRequest<{ id: string; url: string }>("checkout/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  return { checkoutUrl: session.url };
};

export const confirmPremiumCheckout = async (userId: string, sessionId: string) => {
  const company = await requireApprovedEmployerCompany(userId);
  const session = await stripeRequest<{
    client_reference_id: string | null; payment_status: string;
    subscription: string | { id: string } | null;
  }>(`checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (session.client_reference_id !== String(company.company_id) || session.payment_status !== "paid" || !session.subscription) {
    throw new AppError("We could not confirm this subscription. If you were charged, contact support.", 403);
  }
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  const subscription = await stripeRequest<StripeSubscription>(`subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (subscription.metadata?.company_id !== String(company.company_id)) {
    throw new AppError("This subscription does not match your employer account.", 403);
  }
  await saveSubscription(subscription);
  return getEmployerPremiumStatus(userId);
};

type StripeSubscription = {
  id: string; customer: string; status: string; current_period_end: number;
  metadata?: { company_id?: string };
};

const saveSubscription = async (subscription: StripeSubscription) => {
  const companyId = Number(subscription.metadata?.company_id);
  if (!Number.isSafeInteger(companyId) || companyId < 1) return;
  const allowedStatuses = ["active", "trialing", "past_due", "canceled", "incomplete", "unpaid"];
  const status = allowedStatuses.includes(subscription.status) ? subscription.status : "incomplete";
  const periodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000) : null;
  await pool.execute(
    `INSERT INTO employer_subscriptions
       (company_id, stripe_subscription_id, stripe_customer_id, status, current_period_end)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stripe_customer_id = VALUES(stripe_customer_id),
       status = VALUES(status), current_period_end = VALUES(current_period_end)`,
    [companyId, subscription.id, subscription.customer, status, periodEnd],
  );
};

export const processStripeWebhook = async (rawBody: Buffer, signature: string | undefined) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) throw new AppError("Stripe webhook is not configured", 503);
  if (!signature) throw new AppError("Missing Stripe signature", 400);
  const parts = signature.split(",").map((part) => part.split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const candidates = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    throw new AppError("Invalid or expired Stripe signature", 400);
  }
  const expected = createHmac("sha256", webhookSecret).update(`${timestamp}.${rawBody.toString("utf8")}`).digest();
  const valid = candidates.some((candidate) => {
    if (!candidate || !/^[a-f\d]{64}$/i.test(candidate)) return false;
    return timingSafeEqual(expected, Buffer.from(candidate, "hex"));
  });
  if (!valid) throw new AppError("Invalid Stripe signature", 400);
  const event = JSON.parse(rawBody.toString("utf8")) as {
    type: string; data: { object: StripeSubscription };
  };
  if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    await saveSubscription(event.data.object);
  }
  return { received: true };
};
