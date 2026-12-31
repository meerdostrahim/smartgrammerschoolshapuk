export const SCHOOL_DEFAULT = {
  name: "Smart Grammar School Sub Campus Shapuk",
  shortName: "SGST",
  address: "Main Shapuk Road, Sub Campus Shapuk, Gilgit-Baltistan",
  phone: "+92 581 000 0000",
  email: "info@smartgrammarschool.edu.pk",
  logoUrl: "/branding/school-logo.png",
  motto: "Knowledge, Character, Excellence",
};

export type SchoolSettings = typeof SCHOOL_DEFAULT & {
  feeCategories?: string[];
};

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const GENDERS = ["Male", "Female"];
export const STUDENT_STATUSES = ["Active", "Inactive", "Graduated", "Left"];
export const ADMISSION_STATUSES = ["Pending", "Approved", "Rejected"];
export const PAYMENT_STATUSES = ["Paid", "Unpaid", "Partial", "Overdue"];
export const ALL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0) || 0;
  return `Rs ${n.toLocaleString("en-US")}`;
}

export function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function int(value: unknown, fallback = 0): number {
  return Math.trunc(num(value, fallback));
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value.length <= 10 ? `${value}T00:00:00` : value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} ${d.toLocaleTimeString(
    "en-GB",
    { hour: "2-digit", minute: "2-digit" },
  )}`;
}

export function monthLabel(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

export function recentMonths(count = 12): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(monthLabel(d));
  }
  return out;
}

export function monthLabelToIndex(label: string): number {
  const [name, year] = label.split(" ");
  const idx = MONTH_NAMES.indexOf(name);
  if (idx < 0 || !year) return -1;
  return Number(year) * 12 + idx;
}

export type GradingRule = { grade: string; minPercentage: number; maxPercentage: number; remarks?: string | null };

export const DEFAULT_GRADING: GradingRule[] = [
  { grade: "A+", minPercentage: 90, maxPercentage: 100, remarks: "Outstanding" },
  { grade: "A", minPercentage: 80, maxPercentage: 89.99, remarks: "Excellent" },
  { grade: "B", minPercentage: 70, maxPercentage: 79.99, remarks: "Very Good" },
  { grade: "C", minPercentage: 60, maxPercentage: 69.99, remarks: "Good" },
  { grade: "D", minPercentage: 50, maxPercentage: 59.99, remarks: "Satisfactory" },
  { grade: "F", minPercentage: 0, maxPercentage: 49.99, remarks: "Needs Improvement" },
];

export function gradeFor(percentage: number, rules: GradingRule[]): string {
  const sorted = [...rules].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const rule of sorted) {
    if (percentage >= rule.minPercentage) return rule.grade;
  }
  return sorted[sorted.length - 1]?.grade ?? "F";
}

export function passPercentage(rules: GradingRule[]): number {
  const fail = rules.find((r) => r.grade.toUpperCase() === "F");
  if (!fail) return 50;
  return Number(fail.maxPercentage) + 0.01 > 100 ? 40 : Math.round((Number(fail.maxPercentage) + 0.01) * 100) / 100;
}

export function computeResult(
  subjects: { totalMarks: number; obtainedMarks: number }[],
  rules: GradingRule[],
) {
  const totalMarks = subjects.reduce((sum, s) => sum + num(s.totalMarks), 0);
  const obtainedMarks = subjects.reduce((sum, s) => sum + num(s.obtainedMarks), 0);
  const percentage = totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 10000) / 100 : 0;
  const grade = gradeFor(percentage, rules);
  const status = grade.toUpperCase() === "F" ? "Fail" : "Pass";
  return { totalMarks, obtainedMarks, percentage, grade, status };
}

export function feeStatus(total: number, paid: number, dueDate?: string | null): string {
  if (paid >= total && total > 0) return "Paid";
  if (paid > 0) return "Partial";
  if (dueDate && dueDate < todayISO()) return "Overdue";
  return "Unpaid";
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function minutesToTime(mins: number): string {
  const m = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export function timeToMinutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(time.trim());
  if (!match) return 8 * 60;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && h < 12) h += 12;
  if (suffix === "AM" && h === 12) h = 0;
  return h * 60 + m;
}
