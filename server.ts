import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
dotenv.config();

import type { Request, Response } from "express"
import authRouter from "./src/routes/auth.routes.js";
import onboardingRouter from "./src/routes/onboarding.routes.js";
import seekerRouter from "./src/routes/seeker.routes.js";
import employerRouter from "./src/routes/employer.routes.js";
import adminRouter from "./src/routes/admin.routes.js";
import jobsRouter from "./src/routes/jobs.routes.js";
import billingRouter from "./src/routes/billing.routes.js";
import { handleError } from "./src/middlewares/error.middleware.js";

const app = express()
const allowedOrigins = (
  process.env.CORS_ORIGINS ??
  process.env.FRONTEND_ORIGIN ??
  "http://localhost:5173"
).split(",").map((origin) => origin.trim()).filter(Boolean);
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
        }
        callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
}));
app.use(helmet());
app.use("/api/billing", express.raw({ type: "application/json", limit: "64kb" }), billingRouter);
app.use(express.json({ limit: "16kb" }));

app.get("/",(_req: Request, res: Response)=>{
    res.send("Server is running!")
});

app.use("/api/auth", authRouter);
app.use("/api/onboarding", onboardingRouter);
app.use("/api/jobs", jobsRouter);
app.use("/api/seeker", seekerRouter);
app.use("/api/employer", employerRouter);
app.use("/api/admin", adminRouter);
app.use(handleError);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
    console.log(`Server is running on localhost:${port}`)
})
