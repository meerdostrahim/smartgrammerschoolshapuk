import { z } from "zod";

const email = z
  .string()
  .trim()
  .min(5, "Email is required")
  .max(160)
  .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid email address");

const optionalText = (max = 255) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : (v ?? null)));

const optionalNumber = z.coerce.number().int().min(0).optional();

export const loginSchema = z.object({
  email: email,
  password: z.string().min(1, "Password is required").max(200),
  remember: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const userCreateSchema = z.object({
  fullName: z.string().trim().min(3, "Full name is required").max(160),
  email,
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  roleCode: z.enum(["super_admin", "principal", "recripter"]),
  status: z.enum(["active", "inactive"]).default("active"),
  permissions: z.array(z.string()).default([]),
});

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(3).max(160).optional(),
  email: email.optional(),
  password: z.string().min(8).max(200).optional(),
  roleCode: z.enum(["super_admin", "principal", "recripter"]).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  permissions: z.array(z.string()).optional(),
});

export const studentSchema = z.object({
  fullName: z.string().trim().min(3, "Student name is required").max(160),
  fatherName: z.string().trim().min(3, "Father name is required").max(160),
  cnic: optionalText(40),
  dateOfBirth: optionalText(20),
  gender: z.enum(["Male", "Female"]).default("Male"),
  classId: z.coerce.number().int().positive("Class is required"),
  sectionId: z.coerce.number().int().positive().optional().nullable(),
  address: optionalText(500),
  contactNumber: optionalText(40),
  guardianContact: optionalText(40),
  photoUrl: optionalText(500),
  admissionDate: optionalText(20),
  status: z.enum(["Active", "Inactive", "Graduated", "Left"]).default("Active"),
});

export const studentUpdateSchema = studentSchema.partial();

export const admissionSchema = z.object({
  studentName: z.string().trim().min(3, "Student name is required").max(160),
  fatherName: z.string().trim().min(3, "Father name is required").max(160),
  dateOfBirth: optionalText(20),
  gender: z.enum(["Male", "Female"]).default("Male"),
  bForm: optionalText(40),
  previousClass: optionalText(60),
  classAppliedId: z.coerce.number().int().positive("Class applied for is required"),
  previousSchool: optionalText(200),
  guardianName: optionalText(160),
  relationship: optionalText(60),
  contactNumber: optionalText(40),
  alternateContact: optionalText(40),
  address: optionalText(500),
  photoUrl: optionalText(500),
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(["Pending", "Approved", "Rejected"]).default("Pending"),
  remarks: optionalText(500),
  documents: z
    .array(
      z.object({
        docType: z.string().trim().min(2).max(80),
        fileName: z.string().trim().min(1).max(255),
        fileUrl: z.string().trim().min(1).max(500),
      }),
    )
    .optional()
    .default([]),
});

export const admissionUpdateSchema = admissionSchema.partial().extend({
  linkStudent: z.boolean().optional(),
});

export const feeSchema = z.object({
  studentId: z.coerce.number().int().positive("Student is required"),
  feeMonth: z.string().trim().min(3, "Fee month is required").max(40),
  tuitionFee: optionalNumber.default(0),
  admissionFee: optionalNumber.default(0),
  examinationFee: optionalNumber.default(0),
  otherCharges: optionalNumber.default(0),
  otherChargesLabel: optionalText(120),
  dueDate: optionalText(20),
  paidAmount: optionalNumber.default(0),
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  remarks: optionalText(500),
});

export const feeUpdateSchema = z.object({
  tuitionFee: optionalNumber,
  admissionFee: optionalNumber,
  examinationFee: optionalNumber,
  otherCharges: optionalNumber,
  otherChargesLabel: optionalText(120),
  dueDate: optionalText(20),
  paidAmount: optionalNumber,
  paidDate: optionalText(20),
  remarks: optionalText(500),
});

export const challanSchema = z.object({
  feeId: z.coerce.number().int().positive("Fee record is required"),
  issueDate: optionalText(20),
  dueDate: optionalText(20),
});

export const resultSubjectSchema = z.object({
  subjectName: z.string().trim().min(1, "Subject name is required").max(120),
  totalMarks: z.coerce.number().int().min(0).max(10000),
  obtainedMarks: z.coerce.number().int().min(0).max(10000),
});

export const resultSchema = z.object({
  studentId: z.coerce.number().int().positive("Student is required"),
  examName: z.string().trim().min(2, "Examination name is required").max(120),
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  examDate: optionalText(20),
  remarks: optionalText(500),
  subjects: z.array(resultSubjectSchema).min(1, "At least one subject is required"),
});

export const resultUpdateSchema = resultSchema.partial();

export const subjectSchema = z.object({
  classId: z.coerce.number().int().positive("Class is required"),
  name: z.string().trim().min(2, "Subject name is required").max(120),
  weeklyPeriods: z.coerce.number().int().min(1).max(40),
  maxPerDay: z.coerce.number().int().min(1).max(8).default(1),
  isActive: z.boolean().default(true),
});

export const subjectUpdateSchema = subjectSchema.partial();

export const timetableSettingsSchema = z.object({
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  workingDays: z.array(z.string().min(3)).min(1, "Select at least one working day"),
  periodsPerDay: z.coerce.number().int().min(1).max(12),
  periodStartTime: z.string().trim().min(4).max(10),
  periodMinutes: z.coerce.number().int().min(20).max(120),
  breaks: z
    .array(
      z.object({
        afterPeriod: z.coerce.number().int().min(1).max(12),
        label: z.string().trim().min(1).max(40),
        minutes: z.coerce.number().int().min(5).max(120),
        type: z.string().trim().min(1).max(30),
      }),
    )
    .default([]),
});

export const timetableGenerateSchema = z.object({
  classId: z.coerce.number().int().positive("Class is required"),
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  name: optionalText(120),
});

export const timetableEntryUpdateSchema = z.object({
  entries: z.array(
    z.object({
      day: z.string().min(3),
      periodId: z.coerce.number().int().positive(),
      subjectId: z.coerce.number().int().positive().nullable(),
    }),
  ),
});

export const settingsUpdateSchema = z.object({
  school: z
    .object({
      name: z.string().trim().min(3).max(160).optional(),
      shortName: z.string().trim().min(2).max(20).optional(),
      address: z.string().trim().max(300).optional(),
      phone: z.string().trim().max(80).optional(),
      email: z.string().trim().max(160).optional(),
      motto: z.string().trim().max(160).optional(),
      logoUrl: z.string().trim().max(500).optional(),
      feeCategories: z.array(z.string().trim().min(1).max(80)).optional(),
    })
    .optional(),
  grading: z
    .array(
      z.object({
        grade: z.string().trim().min(1).max(10),
        minPercentage: z.coerce.number().min(0).max(100),
        maxPercentage: z.coerce.number().min(0).max(100),
        remarks: z.string().trim().max(120).optional().nullable(),
      }),
    )
    .optional(),
  addClass: z.object({ name: z.string().trim().min(1).max(60) }).optional(),
  addSection: z.object({ classId: z.coerce.number().int().positive(), name: z.string().trim().min(1).max(30) }).optional(),
  addSession: z
    .object({
      name: z.string().trim().min(4).max(60),
      startDate: optionalText(20),
      endDate: optionalText(20),
      isActive: z.boolean().optional().default(false),
    })
    .optional(),
  activateSessionId: z.coerce.number().int().positive().optional(),
  deleteClassId: z.coerce.number().int().positive().optional(),
  deleteSectionId: z.coerce.number().int().positive().optional(),
});

export const uploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"]),
  dataBase64: z.string().min(10),
});
