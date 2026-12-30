import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RowDataPacket } from "mysql2";
import { pool } from "../../config/database.js";
import type {
  EducationInput,
  ExperienceInput,
  OnboardingStatus,
  OnboardingStatusRow,
  ProfileInput,
} from "../../types/types.onboarding.js";
import type { OnboardingStep } from "../../types/constant.types.js";
import { AppError } from "../../utils/app.error.js";

const getUploadDirectory = () =>
  path.resolve(process.env.UPLOAD_DIR ?? "uploads", "resumes");

export const saveProfile = async (userId: string, input: ProfileInput) => {
  await pool.execute("UPDATE users SET full_name = ? WHERE id = ?", [
    input.fullName,
    userId,
  ]);
};

export const saveEducation = async (userId: string, input: EducationInput) => {
  await pool.execute(
    `INSERT INTO candidate_profiles
       (user_id, highest_qualification, institution_name, academic_score, score_type)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       highest_qualification = VALUES(highest_qualification),
       institution_name = VALUES(institution_name),
       academic_score = VALUES(academic_score),
       score_type = VALUES(score_type)`,
    [
      userId,
      input.highestQualification,
      input.institutionName,
      input.academicScore,
      input.scoreType,
    ],
  );
};

export const saveExperience = async (userId: string, input: ExperienceInput) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (!input.hasWorkExperience) {
      await connection.execute("DELETE FROM candidate_work_experience WHERE user_id = ?", [
        userId,
      ]);
      await connection.execute(
        `INSERT INTO candidate_profiles (user_id, has_work_experience)
         VALUES (?, FALSE)
         ON DUPLICATE KEY UPDATE has_work_experience = FALSE`,
        [userId],
      );
    } else {
      await connection.execute(
        `INSERT INTO candidate_work_experience
           (user_id, company_name, job_title, stipend, responsibilities)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           company_name = VALUES(company_name),
           job_title = VALUES(job_title),
           stipend = VALUES(stipend),
           responsibilities = VALUES(responsibilities)`,
        [
          userId,
          input.companyName,
          input.role,
          input.stipend ?? null,
          input.responsibilities,
        ],
      );
      await connection.execute(
        `INSERT INTO candidate_profiles (user_id, has_work_experience)
         VALUES (?, TRUE)
         ON DUPLICATE KEY UPDATE has_work_experience = TRUE`,
        [userId],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const saveResume = async (
  userId: string,
  file: Express.Multer.File,
) => {
  const status = await getOnboardingStatus(userId);
  if (status.nextStep !== "resume" && status.nextStep !== "complete") {
    throw new AppError("Complete your profile, education, and experience steps before uploading a resume", 409);
  }
  if (!file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw new AppError("The uploaded file is not a valid PDF", 400);
  }

  const uploadDirectory = getUploadDirectory();
  await mkdir(uploadDirectory, { recursive: true });
  const filename = `${randomUUID()}.pdf`;
  const storageKey = path.posix.join("resumes", filename);
  const filePath = path.join(uploadDirectory, filename);
  await writeFile(filePath, file.buffer, { flag: "wx" });

  try {
    await pool.execute(
      `INSERT INTO candidate_profiles (user_id, resume_storage_key)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE resume_storage_key = VALUES(resume_storage_key)`,
      [userId, storageKey],
    );
  } catch (error) {
    try {
      await unlink(filePath);
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "Could not save resume or remove the uploaded file",
      );
    }
    throw error;
  }
};

export const setResumeDiscoverability = async (
  userId: string,
  discoverable: boolean,
) => {
  if (discoverable) {
    const [rows] = await pool.execute<Array<{ resume_storage_key: string | null } & RowDataPacket>>(
      "SELECT resume_storage_key FROM candidate_profiles WHERE user_id = ? LIMIT 1",
      [userId],
    );
    if (!rows[0]?.resume_storage_key) {
      throw new AppError("Upload a resume before sharing it with employers", 409);
    }
    await pool.execute(
      `UPDATE candidate_profiles
       SET resume_discoverable = TRUE, resume_discovery_consent_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`,
      [userId],
    );
  } else {
    await pool.execute(
      `UPDATE candidate_profiles
       SET resume_discoverable = FALSE
       WHERE user_id = ?`,
      [userId],
    );
  }
  return { message: discoverable ? "Your resume is now discoverable by approved employers" : "Resume discovery turned off" };
};

export const getOnboardingStatus = async (userId: string): Promise<OnboardingStatus> => {
  const [rows] = await pool.execute<OnboardingStatusRow[]>(
    `SELECT u.full_name, p.highest_qualification, p.institution_name,
            p.academic_score, p.score_type, p.has_work_experience,
            e.company_name, e.job_title, e.stipend, e.responsibilities,
            p.resume_storage_key, p.resume_discoverable
     FROM users u
     LEFT JOIN candidate_profiles p ON p.user_id = u.id
     LEFT JOIN candidate_work_experience e ON e.user_id = u.id
     WHERE u.id = ?`,
    [userId],
  );
  const status = rows[0];
  if (!status) {
    throw new AppError("User not found", 404);
  }

  const education =
    status.highest_qualification !== null &&
    status.institution_name !== null &&
    status.academic_score !== null &&
    status.score_type !== null
      ? {
          highestQualification: status.highest_qualification,
          institutionName: status.institution_name,
          academicScore: Number(status.academic_score),
          scoreType: status.score_type,
        }
      : null;
  const educationComplete = education !== null;
  const experienceAnswered = status.has_work_experience !== null;
  const resumeUploaded = status.resume_storage_key !== null;
  let nextStep: OnboardingStep = "complete";
  if (!status.full_name) {
    nextStep = "profile";
  } else if (!educationComplete) {
    nextStep = "education";
  } else if (!experienceAnswered) {
    nextStep = "experience-check";
  } else if (status.has_work_experience && !status.company_name) {
    nextStep = "experience-details";
  } else if (!resumeUploaded) {
    nextStep = "resume";
  }

  return {
    fullName: status.full_name,
    education,
    hasWorkExperience:
      status.has_work_experience === null
        ? null
        : Boolean(status.has_work_experience),
    experience:
      status.has_work_experience && status.company_name && status.job_title && status.responsibilities
        ? {
            companyName: status.company_name,
            role: status.job_title,
            stipend: status.stipend === null ? null : Number(status.stipend),
            responsibilities: status.responsibilities,
          }
        : null,
    resumeUploaded,
    resumeDiscoverable: Boolean(status.resume_discoverable),
    nextStep,
  };
};
