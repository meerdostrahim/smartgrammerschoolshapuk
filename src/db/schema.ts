import {
  pgTable,
  serial,
  integer,
  text,
  varchar,
  timestamp,
  boolean,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/* ------------------------------------------------------------------ */
/* ACCESS CONTROL                                                      */
/* ------------------------------------------------------------------ */

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  description: text("description"),
  createdAt: now(),
});

export const permissions = pgTable("permissions", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 60 }).notNull().unique(),
  module: varchar("module", { length: 60 }).notNull(),
  label: varchar("label", { length: 120 }).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
});

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 160 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id),
    status: varchar("status", { length: 16 }).default("active").notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("users_role_idx").on(t.roleId)],
);

export const userPermissions = pgTable(
  "user_permissions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permissionId: integer("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("user_permissions_unique").on(t.userId, t.permissionId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 128 }).notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: now(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: varchar("token", { length: 128 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: now(),
});

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 160 }).notNull(),
    ip: varchar("ip", { length: 80 }).default("unknown").notNull(),
    success: boolean("success").default(false).notNull(),
    createdAt: now(),
  },
  (t) => [index("login_attempts_email_idx").on(t.email, t.createdAt)],
);

export const uploads = pgTable("uploads", {
  id: serial("id").primaryKey(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 120 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  data: text("data").notNull(),
  uploadedBy: integer("uploaded_by").references(() => users.id),
  createdAt: now(),
});

/* ------------------------------------------------------------------ */
/* ACADEMIC STRUCTURE                                                  */
/* ------------------------------------------------------------------ */

export const academicSessions = pgTable("academic_sessions", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  startDate: varchar("start_date", { length: 20 }),
  endDate: varchar("end_date", { length: 20 }),
  isActive: boolean("is_active").default(false).notNull(),
  createdAt: now(),
});

export const classes = pgTable("classes", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  displayOrder: integer("display_order").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: now(),
});

export const sections = pgTable(
  "sections",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 30 }).notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("sections_class_name_unique").on(t.classId, t.name)],
);

/* ------------------------------------------------------------------ */
/* STUDENTS                                                            */
/* ------------------------------------------------------------------ */

export const studentSequences = pgTable("student_sequences", {
  key: varchar("key", { length: 40 }).primaryKey(),
  lastValue: integer("last_value").default(0).notNull(),
});

export const students = pgTable(
  "students",
  {
    id: serial("id").primaryKey(),
    rollNo: varchar("roll_no", { length: 30 }).notNull().unique(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    fatherName: varchar("father_name", { length: 160 }).notNull(),
    cnic: varchar("cnic", { length: 40 }),
    dateOfBirth: varchar("date_of_birth", { length: 20 }),
    gender: varchar("gender", { length: 16 }).default("Male").notNull(),
    classId: integer("class_id").references(() => classes.id),
    sectionId: integer("section_id").references(() => sections.id),
    address: text("address"),
    contactNumber: varchar("contact_number", { length: 40 }),
    guardianContact: varchar("guardian_contact", { length: 40 }),
    photoUrl: text("photo_url"),
    admissionDate: varchar("admission_date", { length: 20 }),
    status: varchar("status", { length: 20 }).default("Active").notNull(),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdBy: integer("created_by").references(() => users.id),
  },
  (t) => [
    index("students_class_idx").on(t.classId),
    index("students_section_idx").on(t.sectionId),
    index("students_name_idx").on(t.fullName),
  ],
);

/* ------------------------------------------------------------------ */
/* ADMISSIONS                                                          */
/* ------------------------------------------------------------------ */

export const admissionSequences = pgTable("admission_sequences", {
  key: varchar("key", { length: 40 }).primaryKey(),
  lastValue: integer("last_value").default(0).notNull(),
});

export const admissions = pgTable(
  "admissions",
  {
    id: serial("id").primaryKey(),
    reference: varchar("reference", { length: 40 }).notNull().unique(),
    studentId: integer("student_id").references(() => students.id),
    sessionId: integer("session_id").references(() => academicSessions.id),
    studentName: varchar("student_name", { length: 160 }).notNull(),
    fatherName: varchar("father_name", { length: 160 }).notNull(),
    dateOfBirth: varchar("date_of_birth", { length: 20 }),
    gender: varchar("gender", { length: 16 }).default("Male").notNull(),
    bForm: varchar("b_form", { length: 40 }),
    previousClass: varchar("previous_class", { length: 60 }),
    classAppliedId: integer("class_applied_id").references(() => classes.id),
    previousSchool: varchar("previous_school", { length: 200 }),
    guardianName: varchar("guardian_name", { length: 160 }),
    relationship: varchar("relationship", { length: 60 }),
    contactNumber: varchar("contact_number", { length: 40 }),
    alternateContact: varchar("alternate_contact", { length: 40 }),
    address: text("address"),
    photoUrl: text("photo_url"),
    status: varchar("status", { length: 20 }).default("Pending").notNull(),
    remarks: text("remarks"),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdBy: integer("created_by").references(() => users.id),
  },
  (t) => [index("admissions_status_idx").on(t.status)],
);

export const admissionDocuments = pgTable("admission_documents", {
  id: serial("id").primaryKey(),
  admissionId: integer("admission_id")
    .notNull()
    .references(() => admissions.id, { onDelete: "cascade" }),
  docType: varchar("doc_type", { length: 80 }).notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  fileUrl: text("file_url").notNull(),
  uploadedAt: now(),
});

/* ------------------------------------------------------------------ */
/* FEES & CHALLANS                                                     */
/* ------------------------------------------------------------------ */

export const fees = pgTable(
  "fees",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    sessionId: integer("session_id").references(() => academicSessions.id),
    feeMonth: varchar("fee_month", { length: 40 }).notNull(),
    tuitionFee: integer("tuition_fee").default(0).notNull(),
    admissionFee: integer("admission_fee").default(0).notNull(),
    examinationFee: integer("examination_fee").default(0).notNull(),
    otherCharges: integer("other_charges").default(0).notNull(),
    otherChargesLabel: varchar("other_charges_label", { length: 120 }),
    totalAmount: integer("total_amount").default(0).notNull(),
    paidAmount: integer("paid_amount").default(0).notNull(),
    dueDate: varchar("due_date", { length: 20 }),
    paymentStatus: varchar("payment_status", { length: 20 }).default("Unpaid").notNull(),
    paidDate: varchar("paid_date", { length: 20 }),
    remarks: text("remarks"),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdBy: integer("created_by").references(() => users.id),
  },
  (t) => [index("fees_student_idx").on(t.studentId), index("fees_month_idx").on(t.feeMonth)],
);

export const challanSequences = pgTable("challan_sequences", {
  key: varchar("key", { length: 40 }).primaryKey(),
  lastValue: integer("last_value").default(0).notNull(),
});

export const challans = pgTable(
  "challans",
  {
    id: serial("id").primaryKey(),
    challanNo: varchar("challan_no", { length: 40 }).notNull().unique(),
    serialNo: varchar("serial_no", { length: 40 }).notNull().unique(),
    feeId: integer("fee_id")
      .notNull()
      .references(() => fees.id),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    sessionId: integer("session_id").references(() => academicSessions.id),
    issueDate: varchar("issue_date", { length: 20 }).notNull(),
    dueDate: varchar("due_date", { length: 20 }),
    totalAmount: integer("total_amount").default(0).notNull(),
    status: varchar("status", { length: 20 }).default("Issued").notNull(),
    createdAt: now(),
    createdBy: integer("created_by").references(() => users.id),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("challans_student_idx").on(t.studentId)],
);

/* ------------------------------------------------------------------ */
/* RESULTS                                                             */
/* ------------------------------------------------------------------ */

export const results = pgTable(
  "results",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    sessionId: integer("session_id").references(() => academicSessions.id),
    classId: integer("class_id").references(() => classes.id),
    sectionId: integer("section_id").references(() => sections.id),
    examName: varchar("exam_name", { length: 120 }).notNull(),
    examDate: varchar("exam_date", { length: 20 }),
    totalMarks: integer("total_marks").default(0).notNull(),
    obtainedMarks: integer("obtained_marks").default(0).notNull(),
    percentage: doublePrecision("percentage").default(0).notNull(),
    grade: varchar("grade", { length: 10 }).default("F").notNull(),
    status: varchar("status", { length: 20 }).default("Fail").notNull(),
    remarks: text("remarks"),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdBy: integer("created_by").references(() => users.id),
  },
  (t) => [index("results_student_idx").on(t.studentId), index("results_exam_idx").on(t.examName)],
);

export const resultSubjects = pgTable("result_subjects", {
  id: serial("id").primaryKey(),
  resultId: integer("result_id")
    .notNull()
    .references(() => results.id, { onDelete: "cascade" }),
  subjectName: varchar("subject_name", { length: 120 }).notNull(),
  totalMarks: integer("total_marks").default(0).notNull(),
  obtainedMarks: integer("obtained_marks").default(0).notNull(),
  grade: varchar("grade", { length: 10 }),
});

/* ------------------------------------------------------------------ */
/* TIMETABLE                                                           */
/* ------------------------------------------------------------------ */

export type BreakConfig = {
  afterPeriod: number;
  label: string;
  minutes: number;
  type: string;
};

export const timetableSettings = pgTable("timetable_settings", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => academicSessions.id),
  workingDays: jsonb("working_days").$type<string[]>().notNull(),
  periodsPerDay: integer("periods_per_day").default(6).notNull(),
  periodStartTime: varchar("period_start_time", { length: 10 }).notNull(),
  periodMinutes: integer("period_minutes").default(40).notNull(),
  breaks: jsonb("breaks").$type<BreakConfig[]>().default([]).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: integer("updated_by").references(() => users.id),
});

export const periods = pgTable("periods", {
  id: serial("id").primaryKey(),
  settingId: integer("setting_id")
    .notNull()
    .references(() => timetableSettings.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),
  label: varchar("label", { length: 60 }).notNull(),
  startTime: varchar("start_time", { length: 10 }).notNull(),
  endTime: varchar("end_time", { length: 10 }).notNull(),
  isBreak: boolean("is_break").default(false).notNull(),
  breakType: varchar("break_type", { length: 30 }),
  periodNumber: integer("period_number"),
});

export const subjects = pgTable(
  "subjects",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    weeklyPeriods: integer("weekly_periods").default(4).notNull(),
    maxPerDay: integer("max_per_day").default(1).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("subjects_class_name_unique").on(t.classId, t.name)],
);

export const classTimetables = pgTable(
  "class_timetables",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id),
    sessionId: integer("session_id").references(() => academicSessions.id),
    settingId: integer("setting_id").references(() => timetableSettings.id),
    name: varchar("name", { length: 120 }).notNull(),
    status: varchar("status", { length: 20 }).default("Published").notNull(),
    warnings: jsonb("warnings").$type<string[]>().default([]).notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
    generatedBy: integer("generated_by").references(() => users.id),
    createdAt: now(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("class_timetables_class_idx").on(t.classId)],
);

export const timetableEntries = pgTable(
  "timetable_entries",
  {
    id: serial("id").primaryKey(),
    timetableId: integer("timetable_id")
      .notNull()
      .references(() => classTimetables.id, { onDelete: "cascade" }),
    day: varchar("day", { length: 16 }).notNull(),
    periodId: integer("period_id")
      .notNull()
      .references(() => periods.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id").references(() => subjects.id),
    label: varchar("label", { length: 120 }),
  },
  (t) => [uniqueIndex("timetable_entries_unique").on(t.timetableId, t.day, t.periodId)],
);


/* ------------------------------------------------------------------ */
/* GRADING, SETTINGS, LOGS                                             */
/* ------------------------------------------------------------------ */

export const gradingRules = pgTable("grading_rules", {
  id: serial("id").primaryKey(),
  grade: varchar("grade", { length: 10 }).notNull(),
  minPercentage: doublePrecision("min_percentage").notNull(),
  maxPercentage: doublePrecision("max_percentage").notNull(),
  remarks: varchar("remarks", { length: 120 }),
  sortOrder: integer("sort_order").default(0).notNull(),
});

export const settings = pgTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id),
    userName: varchar("user_name", { length: 160 }).notNull(),
    role: varchar("role", { length: 40 }),
    action: varchar("action", { length: 80 }).notNull(),
    entity: varchar("entity", { length: 60 }),
    entityId: varchar("entity_id", { length: 60 }),
    description: text("description"),
    createdAt: now(),
  },
  (t) => [index("activity_logs_created_idx").on(t.createdAt)],
);
