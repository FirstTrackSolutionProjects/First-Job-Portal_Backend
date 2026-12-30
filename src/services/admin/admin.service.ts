import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "../../config/database.js";
import {
  ADMIN_ROLE,
  DASHBOARD_LIST_LIMIT,
  JOB_STATUSES,
  SUPERADMIN_ROLE,
} from "../../types/constant.types.js";
import type { CompanyStatus, UserRole } from "../../types/constant.types.js";
import type {
  AdminApplicationFilters,
  AdminCompanyFilters,
  AdminJobFilters,
  AdminUserFilters,
} from "../../types/types.admin.js";
import type {
  AdminUserRecord,
  AdminUserDetails,
  AdminCompanyDetails,
  AdminUserRow,
  ApplicationRecord,
  ApplicationRow,
  AuditRecord,
  AuditRow,
  CompanyRecord,
  CompanyRow,
  JobRecord,
  JobRow,
} from "../../types/types.platform.js";
import type { CreateAdminInput } from "../../types/types.platform.js";
import type { CompanyReviewInput, JobReviewInput } from "../../types/types.platform.js";
import { AppError } from "../../utils/app.error.js";
import hashPassword from "../../utils/utils.hashPassword.js";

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

const mapApplication = (row: ApplicationRow): ApplicationRecord => ({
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

const mapCompany = (row: CompanyRow): CompanyRecord => ({
  id: Number(row.id),
  name: row.name,
  website: row.website,
  industry: row.industry,
  description: row.description,
  location: row.location,
  status: row.status,
  isActive: Boolean(row.is_active),
  deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
  reviewNote: row.review_note,
  createdAt: new Date(row.created_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
  ownerName: row.owner_name,
  ownerEmail: row.owner_email,
});

const mapUser = (row: AdminUserRow): AdminUserRecord => ({
  id: Number(row.id),
  fullName: row.full_name,
  email: row.email,
  role: row.role,
  isVerified: Boolean(row.is_verified),
  isActive: Boolean(row.is_active),
  deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
  companyName: row.company_name,
  createdAt: new Date(row.created_at).toISOString(),
});

const mapAudit = (row: AuditRow): AuditRecord => ({
  id: Number(row.id),
  actorName: row.actor_name,
  actorEmail: row.actor_email,
  action: row.action,
  entityType: row.entity_type,
  entityId: row.entity_id === null ? null : Number(row.entity_id),
  details: row.details,
  createdAt: new Date(row.created_at).toISOString(),
});

const recordAudit = async (
  actorId: string,
  action: string,
  entityType: string,
  entityId: number | null,
  details: Record<string, unknown> = {},
) => {
  await pool.execute(
    "INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)",
    [actorId, action, entityType, entityId, JSON.stringify(details)],
  );
};

const auditSelect = `SELECT l.id, actor.full_name AS actor_name, actor.email AS actor_email,
       l.action, l.entity_type, l.entity_id, CAST(l.details AS CHAR) AS details, l.created_at
     FROM admin_audit_log l JOIN users actor ON actor.id = l.actor_id`;

export const getAdminOverview = async (role: UserRole) => {
  const [metrics] = await pool.execute<Array<{
    seekers: number;
    employers: number;
    admins: number;
    active_jobs: number;
    pending_jobs: number;
    pending_companies: number;
    applications: number;
    new_seekers: number;
  } & RowDataPacket>>(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE role = 'seeker') AS seekers,
       (SELECT COUNT(*) FROM users WHERE role = 'employer') AS employers,
       (SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = TRUE) AS admins,
       (SELECT COUNT(*) FROM jobs WHERE status = 'approved') AS active_jobs,
       (SELECT COUNT(*) FROM jobs WHERE status = 'pending') AS pending_jobs,
       (SELECT COUNT(*) FROM companies WHERE status = 'pending') AS pending_companies,
       (SELECT COUNT(*) FROM job_applications) AS applications,
       (SELECT COUNT(*) FROM users WHERE created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)) AS new_seekers`,
  );
  const [auditRows] = await pool.execute<AuditRow[]>(
    `${auditSelect} ORDER BY l.created_at DESC LIMIT 10`,
  );
  const metric = metrics[0];
  return {
    role,
    metrics: {
      seekers: Number(metric?.seekers ?? 0),
      employers: Number(metric?.employers ?? 0),
      admins: Number(metric?.admins ?? 0),
      activeJobs: Number(metric?.active_jobs ?? 0),
      pendingJobs: Number(metric?.pending_jobs ?? 0),
      pendingCompanies: Number(metric?.pending_companies ?? 0),
      applications: Number(metric?.applications ?? 0),
      newAccountsLast7Days: Number(metric?.new_seekers ?? 0),
    },
    recentActivity: auditRows.map(mapAudit),
  };
};

export const listAdminUsers = async (
  filters: AdminUserFilters,
  actorRole: UserRole,
): Promise<{ items: AdminUserRecord[]; total: number; page: number; pageSize: number }> => {
  const clauses = ["1 = 1"];
  const values: Array<string | number> = [];
  if (actorRole !== SUPERADMIN_ROLE) {
    clauses.push("u.role <> 'superadmin'");
  }
  if (filters.role) {
    clauses.push("u.role = ?");
    values.push(filters.role);
  }
  if (filters.search) {
    clauses.push("(u.email LIKE ? OR u.full_name LIKE ? OR c.name LIKE ?)");
    const term = `%${filters.search}%`;
    values.push(term, term, term);
  }
  if (filters.status) {
    if (filters.status === "deleted") clauses.push("u.deleted_at IS NOT NULL");
    else {
      clauses.push("u.deleted_at IS NULL AND u.is_active = ?");
      values.push(filters.status === "active" ? 1 : 0);
    }
  }
  const where = clauses.join(" AND ");
  const offset = (filters.page - 1) * 25;
  const [[countRows], [rows]] = await Promise.all([
    pool.execute<Array<{ total: number } & RowDataPacket>>(
      `SELECT COUNT(DISTINCT u.id) AS total FROM users u
       LEFT JOIN company_users cu ON cu.user_id = u.id
       LEFT JOIN companies c ON c.id = cu.company_id WHERE ${where}`,
      values,
    ),
    pool.execute<AdminUserRow[]>(
      `SELECT u.id, u.full_name, u.email, u.role, u.is_verified, u.is_active,
              u.deleted_at, c.name AS company_name, u.created_at
       FROM users u
       LEFT JOIN company_users cu ON cu.user_id = u.id
       LEFT JOIN companies c ON c.id = cu.company_id
       WHERE ${where}
       ORDER BY u.created_at DESC LIMIT 25 OFFSET ?`,
      [...values, offset],
    ),
  ]);
  return {
    items: rows.map(mapUser),
    total: Number(countRows[0]?.total ?? 0),
    page: filters.page,
    pageSize: 25,
  };
};

export const listAdminCompanies = async (filters: AdminCompanyFilters) => {
  const clauses = ["1 = 1"];
  const values: Array<string | number> = [];
  if (filters.status) {
    clauses.push("c.status = ?");
    values.push(filters.status);
  }
  if (filters.lifecycle === "deleted") clauses.push("c.deleted_at IS NOT NULL");
  else if (filters.lifecycle) {
    clauses.push("c.deleted_at IS NULL AND c.is_active = ?");
    values.push(filters.lifecycle === "active" ? 1 : 0);
  }
  if (filters.search) {
    clauses.push("(c.name LIKE ? OR c.industry LIKE ? OR c.location LIKE ? OR u.email LIKE ?)");
    const term = `%${filters.search}%`;
    values.push(term, term, term, term);
  }
  const [rows] = await pool.execute<CompanyRow[]>(
    `SELECT c.id, c.name, c.website, c.industry, c.description, c.location, c.status,
            c.is_active, c.deleted_at, c.review_note, c.created_at, c.updated_at,
            u.full_name AS owner_name, u.email AS owner_email
     FROM companies c
     LEFT JOIN company_users cu ON cu.company_id = c.id AND cu.membership_role = 'owner'
     LEFT JOIN users u ON u.id = cu.user_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY FIELD(c.status, 'pending', 'rejected', 'approved'), c.created_at DESC LIMIT ?`,
    [...values, DASHBOARD_LIST_LIMIT],
  );
  return rows.map(mapCompany);
};

export const getAdminUserDetails = async (userId: number): Promise<AdminUserDetails> => {
  const [users] = await pool.execute<Array<RowDataPacket & Record<string, any>>>(
    `SELECT id, full_name, email, phone, role, is_verified, is_active, deleted_at,
            created_at, updated_at, last_active_at FROM users WHERE id = ? LIMIT 1`, [userId],
  );
  const user = users[0];
  if (!user) throw new AppError("Account not found", 404);
  const [[profiles], [experience], [memberships], [applications]] = await Promise.all([
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT highest_qualification, institution_name, academic_score, score_type,
              has_work_experience, resume_storage_key, resume_discoverable,
              resume_discovery_consent_at, created_at, updated_at
       FROM candidate_profiles WHERE user_id = ?`, [userId]),
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT company_name, job_title, stipend, responsibilities, created_at, updated_at
       FROM candidate_work_experience WHERE user_id = ?`, [userId]),
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT c.id AS company_id, c.name AS company_name, cu.membership_role,
              c.status AS company_status, c.is_active AS company_active, c.deleted_at AS company_deleted_at
       FROM company_users cu JOIN companies c ON c.id = cu.company_id WHERE cu.user_id = ?`, [userId]),
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT a.id, j.title AS job_title, c.name AS company_name, a.status, a.cover_letter,
              a.applied_at, a.updated_at FROM job_applications a JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id WHERE a.seeker_id = ? ORDER BY a.applied_at DESC`, [userId]),
  ]);
  const profile = profiles[0];
  const work = experience[0];
  return {
    id: Number(user.id), fullName: user.full_name, email: user.email, phone: user.phone,
    role: user.role, isVerified: Boolean(user.is_verified), isActive: Boolean(user.is_active),
    deletedAt: user.deleted_at ? new Date(user.deleted_at).toISOString() : null,
    createdAt: new Date(user.created_at).toISOString(), updatedAt: new Date(user.updated_at).toISOString(),
    lastActiveAt: user.last_active_at ? new Date(user.last_active_at).toISOString() : null,
    seekerProfile: profile ? {
      highestQualification: profile.highest_qualification, institutionName: profile.institution_name,
      academicScore: profile.academic_score === null ? null : Number(profile.academic_score),
      scoreType: profile.score_type, hasWorkExperience: profile.has_work_experience === null ? null : Boolean(profile.has_work_experience),
      resumeAvailable: Boolean(profile.resume_storage_key), resumeDiscoverable: Boolean(profile.resume_discoverable),
      resumeConsentAt: profile.resume_discovery_consent_at ? new Date(profile.resume_discovery_consent_at).toISOString() : null,
      createdAt: new Date(profile.created_at).toISOString(), updatedAt: new Date(profile.updated_at).toISOString(),
    } : null,
    workExperience: work ? { companyName: work.company_name, jobTitle: work.job_title,
      stipend: work.stipend === null ? null : Number(work.stipend), responsibilities: work.responsibilities,
      createdAt: new Date(work.created_at).toISOString(), updatedAt: new Date(work.updated_at).toISOString() } : null,
    companyMemberships: memberships.map((row) => ({ companyId: Number(row.company_id), companyName: row.company_name,
      membershipRole: row.membership_role, companyStatus: row.company_status, companyActive: Boolean(row.company_active),
      companyDeletedAt: row.company_deleted_at ? new Date(row.company_deleted_at).toISOString() : null })),
    applications: applications.map((row) => ({ id: Number(row.id), jobTitle: row.job_title, companyName: row.company_name,
      status: row.status, coverLetter: row.cover_letter, appliedAt: new Date(row.applied_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString() })),
  };
};

export const getAdminUserResume = async (userId: number) => {
  const [rows] = await pool.execute<Array<{ resume_storage_key: string | null } & RowDataPacket>>(
    "SELECT resume_storage_key FROM candidate_profiles WHERE user_id = ? LIMIT 1", [userId]);
  const storageKey = rows[0]?.resume_storage_key;
  if (!storageKey) throw new AppError("This user has no uploaded resume", 404);
  const [directory, filename, ...extra] = storageKey.split("/");
  if (directory !== "resumes" || !filename || extra.length || path.basename(filename) !== filename || !filename.toLowerCase().endsWith(".pdf")) {
    throw new AppError("Resume reference is invalid", 500);
  }
  try { return await readFile(path.resolve(process.env.UPLOAD_DIR ?? "uploads", "resumes", filename)); }
  catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") throw new AppError("Resume file is unavailable", 404);
    throw error;
  }
};

export const getAdminCompanyDetails = async (companyId: number): Promise<AdminCompanyDetails> => {
  const [companies] = await pool.execute<CompanyRow[]>(
    `SELECT c.id, c.name, c.website, c.industry, c.description, c.location, c.status, c.is_active,
            c.deleted_at, c.review_note, c.created_at, c.updated_at,
            u.full_name AS owner_name, u.email AS owner_email FROM companies c
     LEFT JOIN company_users cu ON cu.company_id = c.id AND cu.membership_role = 'owner'
     LEFT JOIN users u ON u.id = cu.user_id WHERE c.id = ? LIMIT 1`, [companyId]);
  if (!companies[0]) throw new AppError("Company not found", 404);
  const [[members], [jobs], [subscriptions]] = await Promise.all([
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT u.id AS user_id, u.full_name, u.email, u.role, u.is_active, cu.membership_role, cu.created_at AS joined_at
       FROM company_users cu JOIN users u ON u.id = cu.user_id WHERE cu.company_id = ? ORDER BY cu.membership_role, u.full_name`, [companyId]),
    pool.execute<JobRow[]>(
      `SELECT j.id, j.company_id, c.name AS company_name, c.status AS company_status, j.title, j.description,
              j.location, j.employment_type, j.work_mode, j.experience_min, j.experience_max,
              j.salary_min, j.salary_max, j.status, j.is_active, j.deleted_at, j.review_note,
              j.created_at, j.updated_at, j.published_at, COUNT(a.id) AS application_count,
              SUM(a.status = 'applied') AS new_application_count FROM jobs j JOIN companies c ON c.id = j.company_id
       LEFT JOIN job_applications a ON a.job_id = j.id WHERE j.company_id = ? GROUP BY j.id ORDER BY j.created_at DESC`, [companyId]),
    pool.execute<Array<RowDataPacket & Record<string, any>>>(
      `SELECT status, current_period_end FROM employer_subscriptions WHERE company_id = ? ORDER BY updated_at DESC LIMIT 1`, [companyId]),
  ]);
  return { company: mapCompany(companies[0]), members: members.map((row) => ({ userId: Number(row.user_id),
    fullName: row.full_name, email: row.email, role: row.role, membershipRole: row.membership_role,
    isActive: Boolean(row.is_active), joinedAt: new Date(row.joined_at).toISOString() })), jobs: jobs.map(mapJob),
    premium: subscriptions[0] ? { status: subscriptions[0].status,
      currentPeriodEnd: subscriptions[0].current_period_end ? new Date(subscriptions[0].current_period_end).toISOString() : null } : null };
};

export const manageUserLifecycle = async (actorId: string, actorRole: UserRole, userId: number, action: "activate" | "deactivate" | "soft-delete" | "restore") => {
  if (String(userId) === actorId) throw new AppError("You cannot change your own account lifecycle", 409);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ role: UserRole; is_active: number } & RowDataPacket>>(
      "SELECT role, is_active FROM users WHERE id = ? FOR UPDATE", [userId]);
    if (!rows[0]) throw new AppError("Account not found", 404);
    if (actorRole !== SUPERADMIN_ROLE && !["seeker", "employer"].includes(rows[0].role)) throw new AppError("You do not have permission to manage this account", 403);
    if (rows[0].role === SUPERADMIN_ROLE && action !== "activate") {
      const [active] = await connection.execute<Array<{ total: number } & RowDataPacket>>(
        "SELECT COUNT(*) AS total FROM users WHERE role = 'superadmin' AND is_active = TRUE AND deleted_at IS NULL");
      if (Number(active[0]?.total ?? 0) <= 1) throw new AppError("The last active superadmin cannot be deactivated or deleted", 409);
    }
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE users SET is_active = ?, deleted_at = ? WHERE id = ?`,
      [action === "activate" || action === "restore" ? 1 : 0, action === "soft-delete" ? new Date() : null, userId]);
    if (!result.affectedRows) throw new AppError("Account lifecycle did not change", 409);
    await connection.execute(`INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, 'user', ?, ?)`,
      [actorId, `user.${action}`, userId, JSON.stringify({ role: rows[0].role })]);
    await connection.commit();
    return { message: `Account ${action === "soft-delete" ? "soft deleted" : action} successfully` };
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
};

export const manageCompanyLifecycle = async (actorId: string, companyId: number, action: "activate" | "deactivate" | "soft-delete" | "restore") => {
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE companies SET is_active = ?, deleted_at = ? WHERE id = ?`,
    [action === "activate" || action === "restore" ? 1 : 0, action === "soft-delete" ? new Date() : null, companyId]);
  if (!result.affectedRows) throw new AppError("Company not found", 404);
  await recordAudit(actorId, `company.${action}`, "company", companyId);
  return { message: `Company ${action === "soft-delete" ? "soft deleted" : action} successfully` };
};

export const listAdminJobs = async (filters: AdminJobFilters) => {
  const clauses = ["1 = 1"];
  const values: Array<string | number> = [];
  if (filters.status) {
    clauses.push("j.status = ?");
    values.push(filters.status);
  }
  if (filters.search) {
    clauses.push("(j.title LIKE ? OR c.name LIKE ? OR j.location LIKE ?)");
    const term = `%${filters.search}%`;
    values.push(term, term, term);
  }
  const where = clauses.join(" AND ");
  const offset = (filters.page - 1) * 25;
  const [[countRows], [rows]] = await Promise.all([
    pool.execute<Array<{ total: number } & RowDataPacket>>(
      `SELECT COUNT(*) AS total FROM jobs j JOIN companies c ON c.id = j.company_id WHERE ${where}`,
      values,
    ),
    pool.execute<JobRow[]>(
      `SELECT j.id, j.company_id, c.name AS company_name, c.status AS company_status,
              j.title, j.description, j.location, j.employment_type, j.work_mode,
              j.experience_min, j.experience_max, j.salary_min, j.salary_max,
              j.status, j.review_note, j.created_at, j.published_at,
              COUNT(a.id) AS application_count, SUM(a.status = 'applied') AS new_application_count
       FROM jobs j JOIN companies c ON c.id = j.company_id
       LEFT JOIN job_applications a ON a.job_id = j.id
       WHERE ${where}
       GROUP BY j.id
       ORDER BY FIELD(j.status, 'pending', 'rejected', 'approved', 'draft', 'closed'), j.created_at DESC
       LIMIT 25 OFFSET ?`,
      [...values, offset],
    ),
  ]);
  return {
    items: rows.map(mapJob),
    total: Number(countRows[0]?.total ?? 0),
    page: filters.page,
    pageSize: 25,
  };
};

export const listAdminApplications = async (filters: AdminApplicationFilters) => {
  const clauses = ["1 = 1"];
  const values: Array<string | number> = [];
  if (filters.status) {
    clauses.push("a.status = ?");
    values.push(filters.status);
  }
  if (filters.search) {
    clauses.push("(j.title LIKE ? OR c.name LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)");
    const term = `%${filters.search}%`;
    values.push(term, term, term, term);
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

export const updateCompanyReview = async (
  actorId: string,
  companyId: number,
  input: CompanyReviewInput,
) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ id: number } & RowDataPacket>>(
      "SELECT id FROM companies WHERE id = ? FOR UPDATE",
      [companyId],
    );
    if (!rows[0]) {
      throw new AppError("Company not found", 404);
    }
    await connection.execute(
      `UPDATE companies SET status = ?, review_note = ?, reviewed_by = ?,
       reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [input.status, input.reviewNote ?? null, actorId, companyId],
    );
    await connection.execute(
      `INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'company', ?, ?)`,
      [actorId, `company.${input.status}`, companyId, JSON.stringify({ reviewNote: input.reviewNote ?? null })],
    );
    await connection.commit();
    return { message: `Company ${input.status}` };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const updateJobReview = async (
  actorId: string,
  jobId: number,
  input: JobReviewInput,
) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ status: string; company_status: string } & RowDataPacket>>(
      `SELECT j.status, c.status AS company_status
       FROM jobs j JOIN companies c ON c.id = j.company_id
       WHERE j.id = ? FOR UPDATE`,
      [jobId],
    );
    const job = rows[0];
    if (!job) {
      throw new AppError("Job not found", 404);
    }
    if (!JOB_STATUSES.includes(job.status as (typeof JOB_STATUSES)[number]) ||
        !["pending", "rejected"].includes(job.status)) {
      throw new AppError("Only pending or rejected jobs can be reviewed", 409);
    }
    if (input.status === "approved" && job.company_status !== "approved") {
      throw new AppError("Approve the employer company before approving this job", 409);
    }
    await connection.execute(
      `UPDATE jobs SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
       published_at = IF(? = 'approved', CURRENT_TIMESTAMP, NULL) WHERE id = ?`,
      [input.status, input.reviewNote ?? null, actorId, input.status, jobId],
    );
    await connection.execute(
      `INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'job', ?, ?)`,
      [actorId, `job.${input.status}`, jobId, JSON.stringify({ reviewNote: input.reviewNote ?? null })],
    );
    await connection.commit();
    return { message: `Job ${input.status}` };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const updateUserStatus = async (
  actorId: string,
  actorRole: UserRole,
  userId: number,
  isActive: boolean,
) => {
  if (String(userId) === actorId) {
    throw new AppError("You cannot deactivate your own account", 409);
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<Array<{ role: UserRole } & RowDataPacket>>(
      "SELECT role FROM users WHERE id = ? FOR UPDATE",
      [userId],
    );
    const target = rows[0];
    if (!target) {
      throw new AppError("Account not found", 404);
    }
    const canManageTarget = actorRole === SUPERADMIN_ROLE
      ? target.role !== SUPERADMIN_ROLE
      : target.role === "seeker" || target.role === "employer";
    if (!canManageTarget) {
      throw new AppError("You do not have permission to change this account", 403);
    }
    await connection.execute("UPDATE users SET is_active = ? WHERE id = ?", [isActive, userId]);
    await connection.execute(
      `INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'user', ?, ?)`,
      [actorId, isActive ? "user.activated" : "user.deactivated", userId, JSON.stringify({ role: target.role })],
    );
    await connection.commit();
    return { message: isActive ? "Account activated" : "Account deactivated" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const createAdmin = async (actorId: string, input: CreateAdminInput) => {
  const passwordHash = await hashPassword(input.password);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute<Array<{ id: number } & RowDataPacket>>(
      "SELECT id FROM users WHERE email = ? FOR UPDATE",
      [input.email],
    );
    if (existing[0]) {
      throw new AppError("An account with this email already exists", 409);
    }
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO users (full_name, email, password_hash, role, is_verified, is_active)
       VALUES (?, ?, ?, ?, TRUE, TRUE)`,
      [input.fullName, input.email, passwordHash, ADMIN_ROLE],
    );
    await connection.execute(
      `INSERT INTO admin_audit_log (actor_id, action, entity_type, entity_id, details)
       VALUES (?, 'admin.created', 'user', ?, ?)`,
      [actorId, result.insertId, JSON.stringify({ email: input.email })],
    );
    await connection.commit();
    return { message: "Admin account created", userId: Number(result.insertId) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const listAdminActivity = async () => {
  const [rows] = await pool.execute<AuditRow[]>(
    `${auditSelect} ORDER BY l.created_at DESC LIMIT ?`,
    [DASHBOARD_LIST_LIMIT],
  );
  return rows.map(mapAudit);
};

export const recordAdminAction = recordAudit;
