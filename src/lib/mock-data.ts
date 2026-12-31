import bcrypt from "bcryptjs";
import { PERMISSION_DEFS, ROLE_CEILING, ROLE_DEFS, type RoleCode } from "./permissions";
import { DEFAULT_GRADING, SCHOOL_DEFAULT, feeStatus, formatDate, money, type GradingRule, type SchoolSettings } from "./utils";

type MockClass = { id: number; name: string; displayOrder: number; monthlyFee: number };
type MockSection = { id: number; classId: number; name: string };
type MockSession = { id: number; name: string; startDate: string | null; endDate: string | null; isActive: boolean };
type MockStudent = {
  id: number;
  rollNo: string;
  fullName: string;
  fatherName: string;
  cnic: string | null;
  dateOfBirth: string | null;
  gender: string;
  classId: number;
  sectionId: number | null;
  address: string | null;
  contactNumber: string | null;
  guardianContact: string | null;
  photoUrl: string | null;
  admissionDate: string;
  status: string;
  createdAt: string;
};
type MockAdmission = {
  id: number;
  reference: string;
  sessionId: number | null;
  studentId: number | null;
  studentName: string;
  fatherName: string;
  dateOfBirth: string | null;
  gender: string;
  bForm: string | null;
  previousClass: string | null;
  classAppliedId: number;
  previousSchool: string | null;
  guardianName: string | null;
  relationship: string | null;
  contactNumber: string | null;
  alternateContact: string | null;
  address: string | null;
  photoUrl: string | null;
  status: string;
  remarks: string | null;
  createdAt: string;
};
type MockFee = {
  id: number;
  studentId: number;
  sessionId: number | null;
  feeMonth: string;
  tuitionFee: number;
  admissionFee: number;
  examinationFee: number;
  otherCharges: number;
  otherChargesLabel: string | null;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  paymentStatus: string;
  paidDate: string | null;
  remarks: string | null;
  createdAt: string;
};
type MockChallan = {
  id: number;
  challanNo: string;
  serialNo: string;
  feeId: number;
  studentId: number;
  sessionId: number | null;
  issueDate: string;
  dueDate: string;
  totalAmount: number;
  status: string;
};
type MockResultSubject = {
  id: number;
  resultId: number;
  subjectName: string;
  totalMarks: number;
  obtainedMarks: number;
  grade: string;
};
type MockResult = {
  id: number;
  studentId: number;
  sessionId: number | null;
  classId: number;
  sectionId: number | null;
  examName: string;
  examDate: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  status: string;
  remarks: string | null;
  createdAt: string;
  subjects: MockResultSubject[];
};
type MockSubject = {
  id: number;
  classId: number;
  name: string;
  code: string | null;
  weeklyPeriods: number;
  maxPerDay: number;
  isActive: boolean;
};
type MockUser = {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  status: string;
  roleCode: RoleCode;
  roleName: string;
  lastLoginAt: string | null;
  createdAt: string;
  permissions: string[];
};
type MockSessionEntry = { userId: number; expiresAt: number };
type MockActivity = {
  id: number;
  userName: string;
  role: string;
  action: string;
  description: string | null;
  createdAt: string;
};
type MockPeriod = {
  id: number;
  settingId: number;
  sequence: number;
  periodNumber: number | null;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
};
type MockTimetableSetting = {
  id: number;
  sessionId: number | null;
  workingDays: string[];
  periodsPerDay: number;
  periodStartTime: string;
  periodMinutes: number;
  breaks: { afterPeriod: number; label: string; minutes: number; type: string }[];
};
type MockTimetable = {
  id: number;
  classId: number;
  sessionId: number | null;
  settingId: number;
  name: string;
  status: string;
  warnings: string[];
  generatedAt: string;
  entries: { id: number; timetableId: number; day: string; periodId: number; subjectId: number | null; label: string | null }[];
};

export type MockStore = {
  school: SchoolSettings;
  grading: GradingRule[];
  classes: MockClass[];
  sections: MockSection[];
  sessions: MockSession[];
  students: MockStudent[];
  admissions: MockAdmission[];
  fees: MockFee[];
  challans: MockChallan[];
  results: MockResult[];
  subjects: MockSubject[];
  users: MockUser[];
  authSessions: Record<string, MockSessionEntry>;
  activity: MockActivity[];
  timetableSetting: MockTimetableSetting;
  periods: MockPeriod[];
  timetables: MockTimetable[];
  counters: { student: number; admission: number; challan: number; nextId: number };
};

function createInitialStore(): MockStore {
  const now = new Date().toISOString();
  const classes: MockClass[] = [
    { id: 1, name: "Playgroup", displayOrder: 1, monthlyFee: 2500 },
    { id: 2, name: "Nursery", displayOrder: 2, monthlyFee: 2500 },
    { id: 3, name: "Grade 1", displayOrder: 3, monthlyFee: 3000 },
    { id: 4, name: "Grade 2", displayOrder: 4, monthlyFee: 3000 },
    { id: 5, name: "Grade 5", displayOrder: 5, monthlyFee: 3500 },
    { id: 6, name: "Grade 8", displayOrder: 6, monthlyFee: 4000 },
    { id: 7, name: "Grade 9", displayOrder: 7, monthlyFee: 4500 },
    { id: 8, name: "Grade 10", displayOrder: 8, monthlyFee: 4500 },
  ];
  const sections: MockSection[] = [
    { id: 1, classId: 1, name: "A" },
    { id: 2, classId: 2, name: "A" },
    { id: 3, classId: 3, name: "A" },
    { id: 4, classId: 3, name: "B" },
    { id: 5, classId: 4, name: "A" },
    { id: 6, classId: 5, name: "A" },
    { id: 7, classId: 6, name: "A" },
    { id: 8, classId: 7, name: "A" },
    { id: 9, classId: 8, name: "A" },
  ];
  const sessions: MockSession[] = [
    { id: 1, name: "2025-2026", startDate: "2025-04-01", endDate: "2026-03-31", isActive: false },
    { id: 2, name: "2026-2027", startDate: "2026-04-01", endDate: "2027-03-31", isActive: true },
  ];
  const students: MockStudent[] = [
    {
      id: 1,
      rollNo: "SGSPK-001",
      fullName: "Ahmed Khan",
      fatherName: "Muhammad Tariq",
      cnic: "52203-1234567-1",
      dateOfBirth: "2016-05-12",
      gender: "Male",
      classId: 5,
      sectionId: 6,
      address: "Main Bazaar Shapuk, Turbat",
      contactNumber: "0300-1234567",
      guardianContact: "0301-1234567",
      photoUrl: null,
      admissionDate: "2026-04-05",
      status: "Active",
      createdAt: now,
    },
    {
      id: 2,
      rollNo: "SGSPK-002",
      fullName: "Aisha Baloch",
      fatherName: "Abdul Rasheed",
      cnic: "52203-2345678-2",
      dateOfBirth: "2015-08-20",
      gender: "Female",
      classId: 6,
      sectionId: 7,
      address: "Shapuk Town, Kech",
      contactNumber: "0302-2345678",
      guardianContact: "0302-9988776",
      photoUrl: null,
      admissionDate: "2026-04-06",
      status: "Active",
      createdAt: now,
    },
    {
      id: 3,
      rollNo: "SGSPK-003",
      fullName: "Bilal Ahmed",
      fatherName: "Hafiz Karim",
      cnic: "52203-3456789-3",
      dateOfBirth: "2013-02-14",
      gender: "Male",
      classId: 7,
      sectionId: 8,
      address: "Satellite Town, Turbat",
      contactNumber: "0333-4567890",
      guardianContact: "0333-4567891",
      photoUrl: null,
      admissionDate: "2026-04-10",
      status: "Active",
      createdAt: now,
    },
    {
      id: 4,
      rollNo: "SGSPK-004",
      fullName: "Fatima Noor",
      fatherName: "Noor Muhammad",
      cnic: "52203-4567890-4",
      dateOfBirth: "2019-11-01",
      gender: "Female",
      classId: 3,
      sectionId: 3,
      address: "Singani Sar, Turbat",
      contactNumber: "0312-5678901",
      guardianContact: "0312-5678902",
      photoUrl: null,
      admissionDate: "2026-04-12",
      status: "Active",
      createdAt: now,
    },
    {
      id: 5,
      rollNo: "SGSPK-005",
      fullName: "Zainab Malik",
      fatherName: "Malik Nasir",
      cnic: "52203-5678901-5",
      dateOfBirth: "2012-03-30",
      gender: "Female",
      classId: 8,
      sectionId: 9,
      address: "Airport Road, Turbat",
      contactNumber: "0345-6789012",
      guardianContact: "0345-6789013",
      photoUrl: null,
      admissionDate: "2026-04-15",
      status: "Active",
      createdAt: now,
    },
  ];
  const admissions: MockAdmission[] = [
    {
      id: 1,
      reference: "SGADM-001",
      sessionId: 2,
      studentId: 1,
      studentName: "Ahmed Khan",
      fatherName: "Muhammad Tariq",
      dateOfBirth: "2016-05-12",
      gender: "Male",
      bForm: "52203-1234567-1",
      previousClass: "Grade 4",
      classAppliedId: 5,
      previousSchool: "Govt Primary School",
      guardianName: "Muhammad Tariq",
      relationship: "Father",
      contactNumber: "0300-1234567",
      alternateContact: null,
      address: "Main Bazaar Shapuk, Turbat",
      photoUrl: null,
      status: "Approved",
      remarks: "Preview admission record",
      createdAt: "2026-04-02T09:00:00.000Z",
    },
    {
      id: 2,
      reference: "SGADM-002",
      sessionId: 2,
      studentId: null,
      studentName: "Sana Ullah",
      fatherName: "Ghulam Qadir",
      dateOfBirth: "2017-07-19",
      gender: "Male",
      bForm: "52203-9876543-1",
      previousClass: "Grade 2",
      classAppliedId: 3,
      previousSchool: "Al-Falah Academy",
      guardianName: "Ghulam Qadir",
      relationship: "Father",
      contactNumber: "0304-7654321",
      alternateContact: null,
      address: "Shapuk, Kech",
      photoUrl: null,
      status: "Pending",
      remarks: "Waiting for verification",
      createdAt: "2026-05-10T10:30:00.000Z",
    },
  ];
  const fees: MockFee[] = [
    {
      id: 1,
      studentId: 1,
      sessionId: 2,
      feeMonth: "December 2026",
      tuitionFee: 3500,
      admissionFee: 0,
      examinationFee: 500,
      otherCharges: 0,
      otherChargesLabel: null,
      totalAmount: 4000,
      paidAmount: 4000,
      dueDate: "2026-12-15",
      paymentStatus: "Paid",
      paidDate: "2026-12-10",
      remarks: "Paid on time",
      createdAt: now,
    },
    {
      id: 2,
      studentId: 2,
      sessionId: 2,
      feeMonth: "December 2026",
      tuitionFee: 4000,
      admissionFee: 0,
      examinationFee: 500,
      otherCharges: 0,
      otherChargesLabel: null,
      totalAmount: 4500,
      paidAmount: 2000,
      dueDate: "2026-12-31",
      paymentStatus: "Partial",
      paidDate: null,
      remarks: "Balance remaining",
      createdAt: now,
    },
    {
      id: 3,
      studentId: 3,
      sessionId: 2,
      feeMonth: "November 2026",
      tuitionFee: 4500,
      admissionFee: 0,
      examinationFee: 0,
      otherCharges: 0,
      otherChargesLabel: null,
      totalAmount: 4500,
      paidAmount: 4500,
      dueDate: "2026-11-15",
      paymentStatus: "Paid",
      paidDate: "2026-11-12",
      remarks: null,
      createdAt: now,
    },
    {
      id: 4,
      studentId: 4,
      sessionId: 2,
      feeMonth: "December 2026",
      tuitionFee: 3000,
      admissionFee: 0,
      examinationFee: 0,
      otherCharges: 200,
      otherChargesLabel: "Library",
      totalAmount: 3200,
      paidAmount: 0,
      dueDate: "2026-12-20",
      paymentStatus: "Unpaid",
      paidDate: null,
      remarks: null,
      createdAt: now,
    },
  ];
  const challans: MockChallan[] = [
    {
      id: 1,
      challanNo: "SGSS-001",
      serialNo: "SGSS-001",
      feeId: 1,
      studentId: 1,
      sessionId: 2,
      issueDate: "2026-12-01",
      dueDate: "2026-12-15",
      totalAmount: 4000,
      status: "Paid",
    },
    {
      id: 2,
      challanNo: "SGSS-002",
      serialNo: "SGSS-002",
      feeId: 2,
      studentId: 2,
      sessionId: 2,
      issueDate: "2026-12-01",
      dueDate: "2026-12-31",
      totalAmount: 4500,
      status: "Issued",
    },
  ];
  const results: MockResult[] = [
    {
      id: 1,
      studentId: 1,
      sessionId: 2,
      classId: 5,
      sectionId: 6,
      examName: "Midterm 2026",
      examDate: "2026-10-20",
      totalMarks: 300,
      obtainedMarks: 262,
      percentage: 87.3,
      grade: "A",
      status: "Pass",
      remarks: "Very good performance",
      createdAt: now,
      subjects: [
        { id: 1, resultId: 1, subjectName: "Mathematics", totalMarks: 100, obtainedMarks: 90, grade: "A+" },
        { id: 2, resultId: 1, subjectName: "English", totalMarks: 100, obtainedMarks: 84, grade: "A" },
        { id: 3, resultId: 1, subjectName: "Science", totalMarks: 100, obtainedMarks: 88, grade: "A" },
      ],
    },
    {
      id: 2,
      studentId: 2,
      sessionId: 2,
      classId: 6,
      sectionId: 7,
      examName: "Midterm 2026",
      examDate: "2026-10-20",
      totalMarks: 300,
      obtainedMarks: 234,
      percentage: 78,
      grade: "B+",
      status: "Pass",
      remarks: "Keep it up",
      createdAt: now,
      subjects: [
        { id: 4, resultId: 2, subjectName: "Mathematics", totalMarks: 100, obtainedMarks: 76, grade: "B+" },
        { id: 5, resultId: 2, subjectName: "English", totalMarks: 100, obtainedMarks: 80, grade: "A" },
        { id: 6, resultId: 2, subjectName: "Science", totalMarks: 100, obtainedMarks: 78, grade: "B+" },
      ],
    },
  ];
  const subjects: MockSubject[] = [
    { id: 1, classId: 5, name: "Mathematics", code: "MATH", weeklyPeriods: 6, maxPerDay: 2, isActive: true },
    { id: 2, classId: 5, name: "English", code: "ENG", weeklyPeriods: 6, maxPerDay: 1, isActive: true },
    { id: 3, classId: 5, name: "Science", code: "SCI", weeklyPeriods: 5, maxPerDay: 1, isActive: true },
    { id: 4, classId: 5, name: "Urdu", code: "URD", weeklyPeriods: 5, maxPerDay: 1, isActive: true },
    { id: 5, classId: 5, name: "Islamiyat", code: "ISL", weeklyPeriods: 4, maxPerDay: 1, isActive: true },
    { id: 6, classId: 5, name: "Computer", code: "CS", weeklyPeriods: 4, maxPerDay: 1, isActive: true },
  ];
  const users: MockUser[] = [
    {
      id: 1,
      fullName: "Super Admin",
      email: "admin@sgst.edu.pk",
      passwordHash: bcrypt.hashSync("Admin@1234", 10),
      status: "active",
      roleCode: "super_admin",
      roleName: "Super Admin",
      lastLoginAt: null,
      createdAt: now,
      permissions: ROLE_CEILING.super_admin,
    },
    {
      id: 2,
      fullName: "Principal",
      email: "principal@sgst.edu.pk",
      passwordHash: bcrypt.hashSync("Principal@1234", 10),
      status: "active",
      roleCode: "principal",
      roleName: "Principal",
      lastLoginAt: null,
      createdAt: now,
      permissions: ROLE_CEILING.principal,
    },
    {
      id: 3,
      fullName: "Office Recripter",
      email: "recripter@sgst.edu.pk",
      passwordHash: bcrypt.hashSync("Recripter@1234", 10),
      status: "active",
      roleCode: "recripter",
      roleName: "Recripter",
      lastLoginAt: null,
      createdAt: now,
      permissions: ROLE_CEILING.recripter,
    },
  ];
  const timetableSetting: MockTimetableSetting = {
    id: 1,
    sessionId: 2,
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    periodsPerDay: 6,
    periodStartTime: "08:00",
    periodMinutes: 40,
    breaks: [{ afterPeriod: 3, label: "Break", minutes: 20, type: "Break" }],
  };
  const periods: MockPeriod[] = [
    { id: 1, settingId: 1, sequence: 1, periodNumber: 1, label: "Period 1", startTime: "08:00", endTime: "08:40", isBreak: false },
    { id: 2, settingId: 1, sequence: 2, periodNumber: 2, label: "Period 2", startTime: "08:40", endTime: "09:20", isBreak: false },
    { id: 3, settingId: 1, sequence: 3, periodNumber: 3, label: "Period 3", startTime: "09:20", endTime: "10:00", isBreak: false },
    { id: 4, settingId: 1, sequence: 4, periodNumber: null, label: "Break", startTime: "10:00", endTime: "10:20", isBreak: true },
    { id: 5, settingId: 1, sequence: 5, periodNumber: 4, label: "Period 4", startTime: "10:20", endTime: "11:00", isBreak: false },
    { id: 6, settingId: 1, sequence: 6, periodNumber: 5, label: "Period 5", startTime: "11:00", endTime: "11:40", isBreak: false },
    { id: 7, settingId: 1, sequence: 7, periodNumber: 6, label: "Period 6", startTime: "11:40", endTime: "12:20", isBreak: false },
  ];
  const entries: MockTimetable["entries"] = [];
  let entryId = 1;
  for (const day of timetableSetting.workingDays) {
    let idx = 0;
    for (const p of periods) {
      if (p.isBreak) continue;
      const subj = subjects[idx % subjects.length]!;
      entries.push({ id: entryId++, timetableId: 1, day, periodId: p.id, subjectId: subj.id, label: subj.name });
      idx += 1;
    }
  }
  const timetables: MockTimetable[] = [
    {
      id: 1,
      classId: 5,
      sessionId: 2,
      settingId: 1,
      name: "Grade 5 Timetable",
      status: "Published",
      warnings: [],
      generatedAt: now,
      entries,
    },
  ];
  const activity: MockActivity[] = [
    {
      id: 1,
      userName: "Admin Preview",
      role: "Super Admin",
      action: "PREVIEW_MODE",
      description: "Running with in-memory preview data (no DATABASE_URL configured).",
      createdAt: now,
    },
  ];

  return {
    school: { ...SCHOOL_DEFAULT },
    grading: DEFAULT_GRADING.map((g) => ({ ...g })),
    classes,
    sections,
    sessions,
    students,
    admissions,
    fees,
    challans,
    results,
    subjects,
    users,
    authSessions: {},
    activity,
    timetableSetting,
    periods,
    timetables,
    counters: { student: 5, admission: 2, challan: 2, nextId: 100 },
  };
}

const globalForMock = globalThis as typeof globalThis & { __sgstMockStoreV2?: MockStore };

export function getMockStore(): MockStore {
  let existing = globalForMock.__sgstMockStoreV2;
  if (!existing || !existing.authSessions || !existing.users.some((u) => u.email === "admin@sgst.edu.pk" && u.passwordHash)) {
    existing = createInitialStore();
    globalForMock.__sgstMockStoreV2 = existing;
  }
  return existing;
}

export function getMockMeta() {
  const store = getMockStore();
  const activeSession = store.sessions.find((s) => s.isActive) ?? store.sessions[store.sessions.length - 1] ?? null;
  return {
    school: store.school,
    classes: store.classes,
    sections: store.sections,
    sessions: store.sessions,
    activeSessionId: activeSession?.id ?? null,
    grading: store.grading,
    permissions: PERMISSION_DEFS.map((p) => ({ code: p.code, module: p.module, label: p.label })),
    roles: ROLE_DEFS.map((r, i) => ({
      id: i + 1,
      code: r.code,
      name: r.name,
      description: r.description,
      ceiling: ROLE_CEILING[r.code],
    })),
    subjects: store.subjects,
    timetableSetting: store.timetableSetting,
  };
}

export function buildMockDashboard(roleCode: string) {
  const store = getMockStore();
  const collected = store.fees.reduce((s, f) => s + f.paidAmount, 0);
  const outstanding = store.fees.reduce((s, f) => s + Math.max(0, f.totalAmount - f.paidAmount), 0);

  const monthMap = new Map<string, { month: string; collected: number; pending: number }>();
  for (const f of store.fees) {
    const cur = monthMap.get(f.feeMonth) ?? { month: f.feeMonth, collected: 0, pending: 0 };
    cur.collected += f.paidAmount;
    cur.pending += Math.max(0, f.totalAmount - f.paidAmount);
    monthMap.set(f.feeMonth, cur);
  }

  const statusMap = new Map<string, { status: string; count: number; amount: number }>();
  for (const f of store.fees) {
    const cur = statusMap.get(f.paymentStatus) ?? { status: f.paymentStatus, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += Math.max(0, f.totalAmount - f.paidAmount);
    statusMap.set(f.paymentStatus, cur);
  }

  const classMap = new Map<string, number>();
  for (const st of store.students) {
    const name = store.classes.find((c) => c.id === st.classId)?.name;
    if (name) classMap.set(name, (classMap.get(name) ?? 0) + 1);
  }

  const admMonthMap = new Map<string, number>();
  for (const a of store.admissions) {
    const m = a.createdAt.slice(0, 7);
    admMonthMap.set(m, (admMonthMap.get(m) ?? 0) + 1);
  }

  const examMap = new Map<string, { sum: number; count: number; passed: number }>();
  for (const r of store.results) {
    const cur = examMap.get(r.examName) ?? { sum: 0, count: 0, passed: 0 };
    cur.sum += r.percentage;
    cur.count += 1;
    if (r.status === "Pass") cur.passed += 1;
    examMap.set(r.examName, cur);
  }

  return {
    role: roleCode,
    cards: {
      totalStudents: store.students.length,
      totalAdmissions: store.admissions.length,
      totalClasses: store.classes.length,
      feeCollected: collected,
      pendingFees: outstanding,
      totalChallans: store.challans.length,
      totalResults: store.results.length,
      activeUsers: store.users.filter((u) => u.status === "active").length,
      totalTimetables: store.timetables.length,
    },
    charts: {
      monthlyCollection: [...monthMap.values()],
      statusBreakdown: [...statusMap.values()],
      studentsByClass: [...classMap.entries()].map(([className, count]) => ({ className, count })),
      admissionsByMonth: [...admMonthMap.entries()].sort().map(([month, count]) => ({ month, count })),
      examPerformance: [...examMap.entries()].map(([examName, v]) => ({
        examName,
        average: Number((v.sum / v.count).toFixed(1)),
        count: v.count,
        passed: v.passed,
      })),
    },
    today: { admissions: 0, fees: 0, results: 0 },
    recent: {
      students: store.students.slice(-5).reverse().map((s) => ({
        id: s.id,
        rollNo: s.rollNo,
        fullName: s.fullName,
        className: store.classes.find((c) => c.id === s.classId)?.name ?? null,
      })),
      admissions: store.admissions.slice(-5).reverse().map((a) => ({
        id: a.id,
        reference: a.reference,
        studentName: a.studentName,
        status: a.status,
        className: store.classes.find((c) => c.id === a.classAppliedId)?.name ?? null,
      })),
      fees: store.fees.slice(-5).reverse().map((f) => {
        const st = store.students.find((x) => x.id === f.studentId);
        return {
          id: f.id,
          feeMonth: f.feeMonth,
          totalAmount: f.totalAmount,
          paidAmount: f.paidAmount,
          paymentStatus: f.paymentStatus,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
        };
      }),
      challans: store.challans.slice(-5).reverse().map((c) => {
        const st = store.students.find((x) => x.id === c.studentId);
        return {
          id: c.id,
          challanNo: c.challanNo,
          totalAmount: c.totalAmount,
          status: c.status,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
        };
      }),
      results: store.results.slice(-5).reverse().map((r) => {
        const st = store.students.find((x) => x.id === r.studentId);
        return {
          id: r.id,
          examName: r.examName,
          percentage: r.percentage,
          grade: r.grade,
          status: r.status,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
        };
      }),
      activity: store.activity.slice(0, 8),
    },
  };
}

export function buildMockReport(type: string) {
  const store = getMockStore();
  if (type === "class_students") {
    const rows = store.classes.map((c) => {
      const sts = store.students.filter((s) => s.classId === c.id);
      return [
        c.name,
        sts.length,
        sts.filter((s) => s.status === "Active").length,
        sts.filter((s) => s.gender === "Male").length,
        sts.filter((s) => s.gender === "Female").length,
      ];
    });
    return {
      title: "Class-wise Student Report",
      subtitle: "Student distribution across all classes (preview data)",
      columns: ["Class", "Total Students", "Active", "Male", "Female"],
      widths: [200, 80, 80, 80, 80],
      rows,
      summary: [`Total students: ${store.students.length}`],
    };
  }
  if (type === "admissions") {
    const rows = store.admissions.map((a) => [
      a.reference,
      a.studentName,
      a.fatherName,
      store.classes.find((c) => c.id === a.classAppliedId)?.name ?? "-",
      a.contactNumber ?? "-",
      formatDate(a.createdAt),
      a.status,
    ]);
    return {
      title: "Admission Report",
      subtitle: "Admission applications with status (preview data)",
      columns: ["Reference", "Student Name", "Father Name", "Class Applied", "Contact", "Applied On", "Status"],
      widths: [64, 108, 108, 70, 74, 66, 52],
      rows,
      summary: [`Total applications: ${rows.length}`],
    };
  }
  if (type === "fee_collection") {
    const map = new Map<string, { records: number; billed: number; collected: number; outstanding: number }>();
    for (const f of store.fees) {
      const cur = map.get(f.feeMonth) ?? { records: 0, billed: 0, collected: 0, outstanding: 0 };
      cur.records += 1;
      cur.billed += f.totalAmount;
      cur.collected += f.paidAmount;
      cur.outstanding += Math.max(0, f.totalAmount - f.paidAmount);
      map.set(f.feeMonth, cur);
    }
    const rows = [...map.entries()].map(([m, v]) => [m, v.records, money(v.billed), money(v.collected), money(v.outstanding)]);
    return {
      title: "Monthly Fee Collection Report",
      subtitle: "Billed versus collected amounts by fee month (preview data)",
      columns: ["Fee Month", "Records", "Total Billed", "Collected", "Outstanding"],
      widths: [140, 70, 105, 105, 105],
      rows,
      summary: [`Total collected: ${money(store.fees.reduce((s, f) => s + f.paidAmount, 0))}`],
    };
  }
  if (type === "pending_fees") {
    const pending = store.fees.filter((f) => f.paidAmount < f.totalAmount);
    const rows = pending.map((f) => {
      const st = store.students.find((s) => s.id === f.studentId);
      const cls = store.classes.find((c) => c.id === st?.classId)?.name ?? "-";
      return [
        st?.rollNo ?? "-",
        st?.fullName ?? "-",
        cls,
        f.feeMonth,
        money(f.totalAmount),
        money(f.paidAmount),
        money(f.totalAmount - f.paidAmount),
        formatDate(f.dueDate),
        feeStatus(f.totalAmount, f.paidAmount, f.dueDate),
      ];
    });
    return {
      title: "Pending Fee Report",
      subtitle: "Outstanding balances by student and fee month (preview data)",
      columns: ["Roll No", "Student Name", "Class", "Fee Month", "Total", "Paid", "Balance", "Due Date", "Status"],
      widths: [56, 104, 54, 78, 58, 54, 58, 62, 50],
      rows,
      summary: [`Outstanding records: ${pending.length}`],
    };
  }
  if (type === "challans") {
    const rows = store.challans.map((c) => {
      const f = store.fees.find((x) => x.id === c.feeId);
      const st = store.students.find((s) => s.id === c.studentId);
      const cls = store.classes.find((x) => x.id === st?.classId)?.name ?? "-";
      return [
        c.challanNo,
        c.serialNo,
        st?.fullName ?? "-",
        st?.rollNo ?? "-",
        cls,
        f?.feeMonth ?? "-",
        money(c.totalAmount),
        formatDate(c.issueDate),
        formatDate(c.dueDate),
        c.status,
      ];
    });
    return {
      title: "Challan Register",
      subtitle: "Generated fee challans with serial numbers (preview data)",
      columns: ["Challan No", "Serial No", "Student", "Roll No", "Class", "Fee Month", "Amount", "Issued", "Due", "Status"],
      widths: [58, 58, 92, 52, 46, 68, 56, 58, 58, 44],
      rows,
      summary: [`Total challans: ${rows.length}`],
    };
  }
  if (type === "results") {
    const rows = store.results.map((r) => {
      const st = store.students.find((s) => s.id === r.studentId);
      const cls = store.classes.find((c) => c.id === r.classId)?.name ?? "-";
      return [
        st?.rollNo ?? "-",
        st?.fullName ?? "-",
        cls,
        r.examName,
        r.totalMarks,
        r.obtainedMarks,
        r.percentage.toFixed(1),
        r.grade,
        r.status,
      ];
    });
    return {
      title: "Examination Result Report",
      subtitle: "Subject totals, percentages and grades (preview data)",
      columns: ["Roll No", "Student Name", "Class", "Examination", "Total", "Obtained", "%", "Grade", "Result"],
      widths: [56, 104, 52, 118, 50, 58, 48, 40, 44],
      rows,
      summary: [`Results: ${rows.length}`],
    };
  }
  if (type === "class_performance") {
    const rows = store.classes
      .map((c) => {
        const rs = store.results.filter((r) => r.classId === c.id);
        if (!rs.length) return null;
        const avg = rs.reduce((s, r) => s + r.percentage, 0) / rs.length;
        const high = Math.max(...rs.map((r) => r.percentage));
        const passed = rs.filter((r) => r.status === "Pass").length;
        return [c.name, rs.length, Number(avg.toFixed(1)), high, passed, Math.round((passed / rs.length) * 100)];
      })
      .filter((r): r is (string | number)[] => r !== null);
    return {
      title: "Class Performance Report",
      subtitle: "Average percentage and pass rate by class (preview data)",
      columns: ["Class", "Results", "Average %", "Highest %", "Passed", "Pass Rate %"],
      widths: [140, 70, 80, 80, 70, 80],
      rows,
      summary: [`Classes covered: ${rows.length}`],
    };
  }
  if (type === "timetable") {
    const rows = store.timetables.map((t) => [
      t.name,
      store.classes.find((c) => c.id === t.classId)?.name ?? "-",
      store.sessions.find((s) => s.id === t.sessionId)?.name ?? "-",
      formatDate(t.generatedAt),
      "Admin Preview",
      t.status,
      `${t.warnings.length} note(s)`,
    ]);
    return {
      title: "Timetable Report",
      subtitle: "All generated class timetables (preview data)",
      columns: ["Timetable", "Class", "Session", "Generated On", "Generated By", "Status", "Notes"],
      widths: [130, 60, 66, 74, 84, 52, 49],
      rows,
      summary: [`Total timetables: ${rows.length}`],
    };
  }
  const rows = store.students.map((s) => [
    s.rollNo,
    s.fullName,
    s.fatherName,
    store.classes.find((c) => c.id === s.classId)?.name ?? "-",
    store.sections.find((sec) => sec.id === s.sectionId)?.name ?? "-",
    formatDate(s.admissionDate),
    s.contactNumber ?? "-",
    s.status,
  ]);
  return {
    title: "Student Registration Report",
    subtitle: "Students registered (preview data)",
    columns: ["Roll No", "Student Name", "Father Name", "Class", "Section", "Admission Date", "Contact", "Status"],
    widths: [62, 110, 110, 60, 45, 70, 70, 50],
    rows,
    summary: [`Total students: ${rows.length}`],
  };
}
