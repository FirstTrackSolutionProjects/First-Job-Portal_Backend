import { Router } from "express";
import multer from "multer";
import {
  getStatusController,
  saveEducationController,
  saveExperienceController,
  saveProfileController,
  saveResumeController,
} from "../controllers/onboarding.controller.js";
import { authenticate, requireSeeker } from "../middlewares/auth.middleware.js";
import { AppError } from "../utils/app.error.js";
import { RESUME_MAX_SIZE_BYTES } from "../types/constant.types.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: RESUME_MAX_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype !== "application/pdf" || !file.originalname.toLowerCase().endsWith(".pdf")) {
      callback(new AppError("Only PDF resumes are supported", 400));
      return;
    }
    callback(null, true);
  },
});

const onboardingRouter = Router();

onboardingRouter.use(authenticate, requireSeeker);
onboardingRouter.get("/", getStatusController);
onboardingRouter.put("/profile", saveProfileController);
onboardingRouter.put("/education", saveEducationController);
onboardingRouter.put("/experience", saveExperienceController);
onboardingRouter.post("/resume", upload.single("resume"), saveResumeController);

export default onboardingRouter;
