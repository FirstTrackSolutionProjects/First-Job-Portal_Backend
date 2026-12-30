import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "../../config/database.js";
import {
  APPLICATION_STATUSES,
  DASHBOARD_LIST_LIMIT,
  EMPLOYER_APPLICATION_STATUSES,
} from "../../types/constant.types.js";
import type { CompanyStatus } from "../../types/constant.types.js";
import type {
  ApplicationRow,
  ApplicationStatusInput,
  CandidateSearchInput,
  CandidateSearchRecord,
  CompanyProfileInput,
  DiscoverableCandidateRow,
  EmployerMembershipRow,
  JobInput,
  JobRecord,
  JobRow,
  Paginated,
} from "../../types/types.platform.js";
import { AppError } from "../../utils/app.error.js";
import { requireEmployerPremium } from "./premium.service.js";

const mapJob = (row: JobRow): JobRecord => ({
  id: Number(row.id),
  companyId: Number(row.company_id),
  companyName: row.company_name,
  companyStatus: row.company_status,
  title: row.title,
  description: row.description,
  location: row.location,
  employmentType: row.employment_type,
  workMode: row.work_mode,
  experienceMin: Number(row.experience_min),
  experienceMax: row.experience_max === null ? null : Number(row.experience_max),
  salaryMin: row.salary_min === null ? null : Number(row.salary_min),
  salaryMax: row.salary_max === null ? null : Number(row.salary_max),
  status: row.status,
  reviewNote: row.review_note,
  createdAt: new Date(row.created_at).toISOString(),
  publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
  applicationCount: Number(row.application_count ?? 0),
  newApplicationCount: Number(row.new_application_count ?? 0),
});

const CANDIDATE_PAGE_SIZE = 20;

const mapApplication = (row: ApplicationRow) => ({
  id: Number(row.id),
  jobId: Number(row.job_id),
  jobTitle: row.job_title,
  companyName: row.company_name,
  seekerId: Number(row.seeker_id),
  seekerName: row.seeker_name,
  seekerEmail: row.seeker_email,
  seekerQualification: row.seeker_qualification,
  seekerInstitution: row.seeker_institution,
  hasResume: Boolean(row.seeker_resume),
  status: row.status,
  coverLetter: row.cover_letter,
  employerNote: row.employer_note,
  appliedAt: new Date(row.applied_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
});

const requireEmployerCompany = async (userId: string): Promise<EmployerMembershipRow> => {
  const [rows] = await pool.execute<EmployerMembershipRow[]>(
    `SELECT c.id AS company_id, c.name AS company_name, c.status AS company_status, c.review_note,
            c.website, c.industry, c.description, c.location,
            c.is_active AS company_is_active, c.deleted_at AS company_deleted_at
     FROM company_users cu JOIN companies c ON c.id = cu.company_id
     WHERE cu.user_id = ? AND cu.membership_role IN ('owner', 'recruiter')
     LIMIT 1`,
    [userId],
  );
  if (!rows[0]) {
    throw new AppError("Your employer account is not connected to a company", 403);
  }
  if (!rows[0].company_is_active || rows[0].company_deleted_at) {
    throw new AppError("This employer company is inactive", 403);
  }
  return rows[0];
};

export const requireApprovedEmployerCompany = async (userId: string) => {
  const company = await requireEmployerCompany(userId);
  if (company.company_status !== "approved") {
    throw new AppError("Your company must be approved to browse candidate profiles", 403);
  }
  return company;
};

export const updateEmployerCompany = async (userId: string, input: CompanyProfileInput) => {
  const company = await requireEmployerCompany(userId);
  await pool.execute(
    `UPDATE companies SET name = ?, website = ?, industry = ?, description = ?,
       location = ?, status = 'pending', review_note = NULL, reviewed_by = NULL, reviewed_at = NULL
     WHERE id = ?`,
    [
      input.name,
      input.website || null,
      input.industry || null,
      input.description || null,
      input.location || null,
      company.company_id,
    ],
  );
  return { message: "Company details saved and sent for review" };
};

const jobSelect = `SELECT j.id, j.company_id, c.name AS company_name, c.status AS company_status,
       j.title, j.description, j.location, j.employment_type, j.work_mode,
       j.experience_min, j.experience_max, j.salary_min, j.salary_max,
       j.status, j.review_note, j.created_at, j.published_at,
       COUNT(a.id) AS application_count,
       SUM(a.status = 'applied') AS new_application_count`;

const ensureJobPublicationAllowed = (companyStatus: CompanyStatus, status: JobInput["status"]) => {
  if (status === "pending" && companyStatus !== "approved") {
    throw new AppError("Your company must be approved before you can publish jobs", 409);
  }
};

export const getEmployerDashboard = async (userId: string) => {
  const company = await requireEmployerCompany(userId);
  const [metricRows] = await pool.execute<Array<{
    jobs: number;
    published: number;
    awaiting_review: number;
    applications: number;
    new_applications: number;
  } & RowDataPacket>>(
    `SELECT COUNT(DISTINCT j.id) AS jobs,
       COUNT(DISTINCT CASE WHEN j.status = 'approved' THEN j.id END) AS published,
       COUNT(DISTINCT CASE WHEN j.status = 'pending' THEN j.id END) AS awaiting_review,
       COUNT(a.id) AS applications,
       SUM(a.status = 'applied') AS new_applications
     FROM jobs j LEFT JOIN job_applications a ON a.job_id = j.id
     WHERE j.company_id = ?`,
    [company.company_id],
  );
  const [jobRows] = await pool.execute<JobRow[]>(
    `${jobSelect}
     FROM jobs j
     JOIN companies c ON c.id = j.company_id
     LEFT JOIN job_applications a ON a.job_id = j.id
     WHERE j.company_id = ?
     GROUP BY j.id
     ORDER BY j.updated_at DESC LIMIT 8`,
    [company.company_id],
  );
  const [appRows] = await pool.execute<ApplicationRow[]>(
    `SELECT a.id, a.job_id, j.title AS job_title, c.name AS company_name,
            a.seeker_id, u.full_name AS seeker_name, u.email AS seeker_email,
            p.highest_qualification AS seeker_qualification,
            p.institution_name AS seeker_institution,
            p.resume_storage_key AS seeker_resume,
            a.status, a.cover_letter, a.employer_note, a.applied_at, a.updated_at
     FROM job_applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN companies c ON c.id = j.company_id
     JOIN users u ON u.id = a.seeker_id
     LEFT JOIN candidate_profiles p ON p.user_id = u.id
     WHERE j.company_id = ?
     ORDER BY a.applied_at DESC LIMIT 8`,
    [company.company_id],
  );
  const metrics = metricRows[0];
  return {
    company: {
      id: Number(company.company_id),
      name: company.company_name,
      status: company.company_status,
      reviewNote: company.review_note,
      website: company.website,
      industry: company.industry,
      description: company.description,
      location: company.location,
    },
    metrics: {
      jobs: Number(metrics?.jobs ?? 0),
      publishedJobs: Number(metrics?.published ?? 0),
      awaitingReview: Number(metrics?.awaiting_review ?? 0),
      applications: Number(metrics?.applications ?? 0),
      newApplications: Number(metrics?.new_applications ?? 0),
    },
    jobs: jobRows.map(mapJob),
    recentApplications: appRows.map(mapApplication),
  };
};

export const listEmployerJobs = async (userId: string) => {
  const company = await requireEmployerCompany(userId);
  const [rows] = await pool.execute<JobRow[]>(
    `${jobSelect}
     FROM jobs j JOIN companies c ON c.id = j.company_id
     LEFT JOIN job_applications a ON a.job_id = j.id
     WHERE j.company_id = ?
     GROUP BY j.id
     ORDER BY j.updated_at DESC LIMIT ?`,
    [company.company_id, DASHBOARD_LIST_LIMIT],
  );
  return { companyStatus: company.company_status, jobs: rows.map(mapJob) };
};

export const saveEmployerJob = async (userId: string, input: JobInput, jobId?: number) => {
  const company = await requireEmployerCompany(userId);
  ensureJobPublicationAllowed(company.company_status, input.status);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (jobId) {
      const [existing] = await connection.execute<Array<{ id: number } & RowDataPacket>>(
        "SELECT id FROM jobs WHERE id = ? AND company_id = ? FOR UPDATE",
        [jobId, company.company_id],
      );
      if (!existing[0]) {
        throw new AppError("Job not found", 404);
      }
      await connection.execute(
        `UPDATE jobs SET title = ?, description = ?, location = ?, employment_type = ?,
           work_mode = ?, experience_min = ?, experience_max = ?, salary_min = ?,
           salary_max = ?, status = ?, reviewed_by = NULL, reviewed_at = NULL, review_note = NULL,
           published_at = IF(? = 'pending', NULL, published_at)
         WHERE id = ? AND company_id = ?`,
        [
          input.title, input.description, input.location, input.employmentType,
          input.workMode, input.experienceMin, input.experienceMax, input.salaryMin,
          input.salaryMax, input.status, input.status, jobId, company.company_id,
        ],
      );
    } else {
      await connection.execute<ResultSetHeader>(
        `INSERT INTO jobs
          (company_id, created_by, title, description, location, employment_type, work_mode,
           experience_min, experience_max, salary_min, salary_max, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          company.company_id, userId, input.title, input.description, input.location,
          input.employmentType, input.workMode, input.experienceMin, input.experienceMax,
          input.salaryMin, input.salaryMax, input.status,
        ],
      );
    }
    await connection.commit();
    return { message: jobId ? "Job updated" : "Job created" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const closeEmployerJob = async (userId: string, jobId: number) => {
  const company = await requireEmployerCompany(userId);
  const [result] = await pool.execute<ResultSetHeader>(
    "UPDATE jobs SET status = 'closed' WHERE id = ? AND company_id = ? AND status = 'approved'",
    [jobId, company.company_id],
  );
  if (result.affectedRows === 0) {
    throw new AppError("Only a published job can be closed", 409);
  }
  return { message: "Job closed" };
};

export const listEmployerApplications = async (userId: string, status?: string) => {
  const company = await requireEmployerCompany(userId);
  const clauses = ["j.company_id = ?"];
  const values: Array<string | number> = [company.company_id];
  if (status) {
    clauses.push("a.status = ?");
    values.push(status);
  }
  const [rows] = await pool.execute<ApplicationRow[]>(
    `SELECT a.id, a.job_id, j.title AS job_title, c.name AS company_name,
            a.seeker_id, u.full_name AS seeker_name, u.email AS seeker_email,
            p.highest_qualification AS seeker_qualification,
            p.institution_name AS seeker_institution,
            p.resume_storage_key AS seeker_resume,
            a.status, a.cover_letter, a.employer_note, a.applied_at, a.updated_at
     FROM job_applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN companies c ON c.id = j.company_id
     JOIN users u ON u.id = a.seeker_id
     LEFT JOIN candidate_profiles p ON p.user_id = u.id
     WHERE ${clauses.join(" AND ")}
     ORDER BY a.applied_at DESC LIMIT ?`,
    [...values, DASHBOARD_LIST_LIMIT],
  );
  return rows.map(mapApplication);
};

export const listDiscoverableCandidates = async (
  userId: string,
  filters: CandidateSearchInput,
): Promise<Paginated<CandidateSearchRecord>> => {
  await requireApprovedEmployerCompany(userId);
  await requireEmployerPremium(userId);
  const clauses = [
    "u.role = 'seeker'",
    "u.is_verified = TRUE",
    "u.is_active = TRUE",
    "u.full_name IS NOT NULL",
    "p.resume_discoverable = TRUE",
    "p.resume_storage_key IS NOT NULL",
  ];
  const values: Array<string | number> = [];
  if (filters.search) {
    clauses.push(
      "(u.full_name LIKE ? OR p.highest_qualification LIKE ? OR p.institution_name LIKE ? OR e.company_name LIKE ? OR e.job_title LIKE ?)",
    );
    const searchTerm = `%${filters.search}%`;
    values.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  const where = clauses.join(" AND ");
  const offset = (filters.page - 1) * CANDIDATE_PAGE_SIZE;
  const [[countRows], [rows]] = await Promise.all([
    pool.execute<Array<{ total: number } & RowDataPacket>>(
      `SELECT COUNT(*) AS total
       FROM users u
       JOIN candidate_profiles p ON p.user_id = u.id
       LEFT JOIN candidate_work_experience e ON e.user_id = u.id
       WHERE ${where}`,
      values,
    ),
    pool.execute<DiscoverableCandidateRow[]>(
      `SELECT u.id AS seeker_id, u.full_name, p.highest_qualification,
              p.institution_name, p.academic_score, p.score_type,
              p.has_work_experience, e.company_name AS experience_company,
              e.job_title AS experience_title
       FROM users u
       JOIN candidate_profiles p ON p.user_id = u.id
       LEFT JOIN candidate_work_experience e ON e.user_id = u.id
       WHERE ${where}
       ORDER BY p.resume_discovery_consent_at DESC, p.updated_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      [...values, CANDIDATE_PAGE_SIZE, offset],
    ),
  ]);
  const total = Number(countRows[0]?.total ?? 0);
  return {
    items: rows.map((row) => ({
      seekerId: Number(row.seeker_id),
      fullName: row.full_name,
      highestQualification: row.highest_qualification,
      institutionName: row.institution_name,
      academicScore: row.academic_score === null ? null : Number(row.academic_score),
      scoreType: row.score_type,
      hasWorkExperience: Boolean(row.has_work_experience),
      experienceCompany: row.experience_company,
      experienceTitle: row.experience_title,
    })),
    pagination: {
      page: filters.page,
      pageSize: CANDIDATE_PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / CANDIDATE_PAGE_SIZE),
    },
  };
};

const readResumeFile = async (storageKey: string, subject: string) => {
  const [directory, safeFilename, ...extraSegments] = storageKey.split("/");
  if (
    directory !== "resumes" ||
    !safeFilename ||
    extraSegments.length > 0 ||
    path.basename(safeFilename) !== safeFilename ||
    !safeFilename.toLowerCase().endsWith(".pdf")
  ) {
    throw new AppError(`${subject} resume reference is invalid`, 500);
  }
  try {
    return await readFile(path.resolve(process.env.UPLOAD_DIR ?? "uploads", "resumes", safeFilename));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new AppError(`${subject} resume file is unavailable`, 404);
    }
    throw error;
  }
};

export const getApplicantResume = async (userId: string, applicationId: number) => {
  const company = await requireEmployerCompany(userId);
  const [rows] = await pool.execute<Array<{ resume_storage_key: string | null } & RowDataPacket>>(
    `SELECT p.resume_storage_key
     FROM job_applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN candidate_profiles p ON p.user_id = a.seeker_id
     WHERE a.id = ? AND j.company_id = ?
     LIMIT 1`,
    [applicationId, company.company_id],
  );
  const storageKey = rows[0]?.resume_storage_key;
  if (!storageKey) {
    throw new AppError("Resume not found for this applicant", 404);
  }
  return readResumeFile(storageKey, "Applicant");
};

export const getDiscoverableCandidateResume = async (userId: string, seekerId: number) => {
  await requireApprovedEmployerCompany(userId);
  await requireEmployerPremium(userId);
  const [rows] = await pool.execute<Array<{ resume_storage_key: string } & RowDataPacket>>(
    `SELECT p.resume_storage_key
     FROM users u
     JOIN candidate_profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'seeker' AND u.is_verified = TRUE
       AND u.is_active = TRUE AND p.resume_discoverable = TRUE
       AND p.resume_storage_key IS NOT NULL
     LIMIT 1`,
    [seekerId],
  );
  const storageKey = rows[0]?.resume_storage_key;
  if (!storageKey) {
    throw new AppError("Candidate resume is not available", 404);
  }
  return readResumeFile(storageKey, "Candidate");
};

export const getDiscoverableCandidateProfile = async (userId: string, seekerId: number) => {
  await requireApprovedEmployerCompany(userId);
  await requireEmployerPremium(userId);
  const [rows] = await pool.execute<Array<{
    seeker_id: number; full_name: string; highest_qualification: string; institution_name: string;
    academic_score: number | string | null; score_type: string | null; has_work_experience: number | null;
    experience_company: string | null; experience_title: string | null; responsibilities: string | null;
  } & RowDataPacket>>(
    `SELECT u.id AS seeker_id, u.full_name, p.highest_qualification, p.institution_name,
            p.academic_score, p.score_type, p.has_work_experience,
            e.company_name AS experience_company, e.job_title AS experience_title,
            e.responsibilities
     FROM users u JOIN candidate_profiles p ON p.user_id = u.id
     LEFT JOIN candidate_work_experience e ON e.user_id = u.id
     WHERE u.id = ? AND u.role = 'seeker' AND u.is_verified = TRUE AND u.is_active = TRUE
       AND p.resume_discoverable = TRUE AND p.resume_storage_key IS NOT NULL LIMIT 1`,
    [seekerId],
  );
  const profile = rows[0];
  if (!profile) throw new AppError("This candidate profile is not available", 404);
  return {
    seekerId: Number(profile.seeker_id), fullName: profile.full_name,
    highestQualification: profile.highest_qualification, institutionName: profile.institution_name,
    academicScore: profile.academic_score === null ? null : Number(profile.academic_score),
    scoreType: profile.score_type, hasWorkExperience: Boolean(profile.has_work_experience),
    experienceCompany: profile.experience_company, experienceTitle: profile.experience_title,
    responsibilities: profile.responsibilities,
  };
};

export const updateEmployerApplication = async (
  userId: string,
  applicationId: number,
  input: ApplicationStatusInput,
) => {
  const company = await requireEmployerCompany(userId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ status: string } & RowDataPacket>>(
      `SELECT a.status FROM job_applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE a.id = ? AND j.company_id = ? FOR UPDATE`,
      [applicationId, company.company_id],
    );
    const currentStatus = rows[0]?.status;
    if (!currentStatus) {
      throw new AppError("Application not found", 404);
    }
    const allowedTransitions: Record<string, readonly string[]> = {
      applied: EMPLOYER_APPLICATION_STATUSES,
      shortlisted: ["interview", "rejected", "hired"],
      interview: ["rejected", "hired"],
      rejected: [],
      hired: [],
      withdrawn: [],
    };
    if (!allowedTransitions[currentStatus]?.includes(input.status)) {
      throw new AppError(`An application in '${currentStatus}' cannot move to '${input.status}'`, 409);
    }
    await connection.execute(
      "UPDATE job_applications SET status = ?, employer_note = ? WHERE id = ?",
      [input.status, input.employerNote ?? null, applicationId],
    );
    await connection.commit();
    return { message: "Application status updated" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};
