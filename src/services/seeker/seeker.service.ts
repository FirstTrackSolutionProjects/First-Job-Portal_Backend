import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { pool } from "../../config/database.js";
import {
  DASHBOARD_LIST_LIMIT,
  SEEKER_ROLE,
} from "../../types/constant.types.js";
import type {
  ApplicationRow,
  JobFilters,
  JobRecord,
  JobRow,
  Paginated,
} from "../../types/types.platform.js";
import { AppError } from "../../utils/app.error.js";
import { getOnboardingStatus } from "../onboarding/onboarding.service.js";

const PAGE_SIZE = 20;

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
  ...(row.application_count === undefined ? {} : { applicationCount: Number(row.application_count) }),
  ...(row.new_application_count === undefined ? {} : { newApplicationCount: Number(row.new_application_count) }),
});

const mapApplication = (row: ApplicationRow) => ({
  id: Number(row.id),
  jobId: Number(row.job_id),
  jobTitle: row.job_title,
  companyName: row.company_name,
  status: row.status,
  coverLetter: row.cover_letter,
  employerNote: row.employer_note,
  appliedAt: new Date(row.applied_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
});

const buildJobFilter = (filters: JobFilters) => {
  const clauses = ["j.status = 'approved'", "c.status = 'approved'", "c.is_active = TRUE", "c.deleted_at IS NULL"];
  const values: Array<string | number> = [];
  if (filters.search) {
    clauses.push("(j.title LIKE ? OR j.description LIKE ? OR c.name LIKE ?)");
    const searchTerm = `%${filters.search}%`;
    values.push(searchTerm, searchTerm, searchTerm);
  }
  if (filters.location) {
    clauses.push("j.location LIKE ?");
    values.push(`%${filters.location}%`);
  }
  if (filters.employmentType) {
    clauses.push("j.employment_type = ?");
    values.push(filters.employmentType);
  }
  if (filters.workMode) {
    clauses.push("j.work_mode = ?");
    values.push(filters.workMode);
  }
  return { where: clauses.join(" AND "), values };
};

const jobSelect = `SELECT j.id, j.company_id, c.name AS company_name, c.status AS company_status,
       j.title, j.description, j.location, j.employment_type, j.work_mode,
       j.experience_min, j.experience_max, j.salary_min, j.salary_max,
       j.status, j.review_note, j.created_at, j.published_at`;

export const listPublishedJobs = async (filters: JobFilters): Promise<Paginated<JobRecord>> => {
  const { where, values } = buildJobFilter(filters);
  const offset = (filters.page - 1) * PAGE_SIZE;
  const [[countRows], [rows]] = await Promise.all([
    pool.execute<Array<{ total: number } & RowDataPacket>>(
      `SELECT COUNT(*) AS total FROM jobs j JOIN companies c ON c.id = j.company_id WHERE ${where}`,
      values,
    ),
    pool.execute<JobRow[]>(
      `${jobSelect}
       FROM jobs j JOIN companies c ON c.id = j.company_id
       WHERE ${where}
       ORDER BY j.published_at DESC, j.id DESC
       LIMIT ? OFFSET ?`,
      [...values, PAGE_SIZE, offset],
    ),
  ]);
  const total = Number(countRows[0]?.total ?? 0);
  return {
    items: rows.map(mapJob),
    pagination: { page: filters.page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
  };
};

export const getMarketplaceOverview = async () => {
  const [metricRows] = await pool.execute<Array<{
    jobs: number;
    companies: number;
    seekers: number;
    applications: number;
  } & RowDataPacket>>(
    `SELECT
       (SELECT COUNT(*) FROM jobs j JOIN companies c ON c.id = j.company_id WHERE j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL) AS jobs,
       (SELECT COUNT(DISTINCT j.company_id) FROM jobs j JOIN companies c ON c.id = j.company_id WHERE j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL) AS companies,
       (SELECT COUNT(*) FROM users WHERE role = 'seeker' AND is_verified = TRUE AND is_active = TRUE) AS seekers,
       (SELECT COUNT(*) FROM job_applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id WHERE j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL) AS applications`,
  );
  const [jobRows] = await pool.execute<JobRow[]>(
    `${jobSelect}
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL
     ORDER BY j.published_at DESC LIMIT 4`,
  );
  const [companyRows] = await pool.execute<Array<{
    id: number;
    name: string;
    industry: string | null;
    location: string | null;
    openings: number;
  } & RowDataPacket>>(
    `SELECT c.id, c.name, c.industry, c.location, COUNT(j.id) AS openings
     FROM companies c JOIN jobs j ON j.company_id = c.id AND j.status = 'approved'
     WHERE c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL
     GROUP BY c.id
     ORDER BY openings DESC, c.name
     LIMIT 4`,
  );
  const metrics = metricRows[0];
  return {
    metrics: {
      jobs: Number(metrics?.jobs ?? 0),
      companies: Number(metrics?.companies ?? 0),
      seekers: Number(metrics?.seekers ?? 0),
      applications: Number(metrics?.applications ?? 0),
    },
    jobs: jobRows.map(mapJob),
    companies: companyRows.map((company) => ({
      id: Number(company.id),
      name: company.name,
      industry: company.industry,
      location: company.location,
      openings: Number(company.openings),
    })),
  };
};

export const getPublishedJob = async (jobId: number) => {
  const [rows] = await pool.execute<JobRow[]>(
    `${jobSelect}
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE j.id = ? AND j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL
     LIMIT 1`,
    [jobId],
  );
  if (!rows[0]) {
    throw new AppError("Job not found", 404);
  }
  return mapJob(rows[0]);
};

export const applyForJob = async (seekerId: string, jobId: number, coverLetter?: string) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [jobRows] = await connection.execute<Array<{ id: number } & RowDataPacket>>(
      `SELECT j.id FROM jobs j JOIN companies c ON c.id = j.company_id
       WHERE j.id = ? AND j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL
       FOR UPDATE`,
      [jobId],
    );
    if (!jobRows[0]) {
      throw new AppError("This job is no longer available", 404);
    }

    const [profileRows] = await connection.execute<Array<{
      full_name: string | null;
      highest_qualification: string | null;
      institution_name: string | null;
      academic_score: number | string | null;
      score_type: string | null;
      has_work_experience: number | null;
      resume_storage_key: string | null;
    } & RowDataPacket>>(
      `SELECT u.full_name, p.highest_qualification, p.institution_name, p.academic_score,
              p.score_type, p.has_work_experience, p.resume_storage_key
       FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id
       WHERE u.id = ? AND u.role = ? AND u.is_verified = TRUE AND u.is_active = TRUE
       FOR UPDATE`,
      [seekerId, SEEKER_ROLE],
    );
    const profile = profileRows[0];
    if (
      !profile?.full_name ||
      !profile.highest_qualification ||
      !profile.institution_name ||
      profile.academic_score === null ||
      !profile.score_type ||
      profile.has_work_experience === null ||
      !profile.resume_storage_key
    ) {
      throw new AppError("Complete your seeker profile and upload a resume before applying", 409);
    }

    const [existing] = await connection.execute<Array<{ id: number } & RowDataPacket>>(
      "SELECT id FROM job_applications WHERE job_id = ? AND seeker_id = ? FOR UPDATE",
      [jobId, seekerId],
    );
    if (existing[0]) {
      throw new AppError("You have already applied for this job", 409);
    }

    await connection.execute<ResultSetHeader>(
      "INSERT INTO job_applications (job_id, seeker_id, cover_letter) VALUES (?, ?, ?)",
      [jobId, seekerId, coverLetter ?? null],
    );
    await connection.commit();
    return { message: "Your application was submitted" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const listMyApplications = async (seekerId: string) => {
  const [rows] = await pool.execute<ApplicationRow[]>(
    `SELECT a.id, a.job_id, j.title AS job_title, c.name AS company_name,
            a.seeker_id, NULL AS seeker_name, '' AS seeker_email,
            NULL AS seeker_qualification, NULL AS seeker_institution,
            NULL AS seeker_resume, a.status, a.cover_letter, a.employer_note,
            a.applied_at, a.updated_at
     FROM job_applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN companies c ON c.id = j.company_id
     WHERE a.seeker_id = ?
     ORDER BY a.applied_at DESC
     LIMIT ?`,
    [seekerId, DASHBOARD_LIST_LIMIT],
  );
  return rows.map(mapApplication);
};

export const withdrawApplication = async (seekerId: string, applicationId: number) => {
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE job_applications SET status = 'withdrawn'
     WHERE id = ? AND seeker_id = ? AND status IN ('applied', 'shortlisted')`,
    [applicationId, seekerId],
  );
  if (result.affectedRows === 0) {
    throw new AppError("This application cannot be withdrawn", 409);
  }
  return { message: "Application withdrawn" };
};

export const getSeekerDashboard = async (seekerId: string) => {
  const [metricRows] = await pool.execute<Array<{
    total: number;
    in_review: number;
    interviews: number;
    offers: number;
  } & RowDataPacket>>(
    `SELECT COUNT(*) AS total,
       SUM(status IN ('applied', 'shortlisted')) AS in_review,
       SUM(status = 'interview') AS interviews,
       SUM(status = 'hired') AS offers
     FROM job_applications WHERE seeker_id = ?`,
    [seekerId],
  );
  const [jobRows] = await pool.execute<JobRow[]>(
    `${jobSelect}
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE j.status = 'approved' AND c.status = 'approved' AND c.is_active = TRUE AND c.deleted_at IS NULL
     ORDER BY j.published_at DESC LIMIT 5`,
  );
  const applications = await listMyApplications(seekerId);
  const onboarding = await getOnboardingStatus(seekerId);
  const stepIndex = ["profile", "education", "experience-check", "experience-details", "resume", "complete"]
    .indexOf(onboarding.nextStep);
  const profileCompletion = onboarding.nextStep === "complete"
    ? 100
    : Math.max(0, Math.round((stepIndex / 5) * 100));
  const metrics = metricRows[0];
  return {
    profileCompletion,
    profileComplete: onboarding.nextStep === "complete",
    nextStep: onboarding.nextStep,
    resumeUploaded: onboarding.resumeUploaded,
    resumeDiscoverable: onboarding.resumeDiscoverable,
    metrics: {
      applications: Number(metrics?.total ?? 0),
      inReview: Number(metrics?.in_review ?? 0),
      interviews: Number(metrics?.interviews ?? 0),
      offers: Number(metrics?.offers ?? 0),
    },
    recentApplications: applications.slice(0, 5),
    recommendedJobs: jobRows.map(mapJob),
  };
};
