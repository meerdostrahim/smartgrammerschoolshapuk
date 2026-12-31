import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  academicSessions,
  admissions,
  challans,
  classTimetables,
  classes,
  fees,
  results,
  sections,
  students,
  users,
} from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { buildMockReport } from "@/lib/mock-data";
import { ApiError, handle, searchParamsOf } from "@/lib/http";
import { buildReportPdf, pdfResponse } from "@/lib/pdf";
import { getSchoolSettings } from "@/lib/settings";
import { feeStatus, formatDate, money } from "@/lib/utils";

export const dynamic = "force-dynamic";

type ReportPayload = {
  title: string;
  subtitle: string;
  columns: string[];
  widths?: number[];
  rows: (string | number)[][];
  summary: string[];
};

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requirePermission("reports.view");
    const params = searchParamsOf(req);
    const type = params.get("type") ?? "students";
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const classId = Number(params.get("classId") ?? 0);
    const sessionId = Number(params.get("sessionId") ?? 0);
    const examName = params.get("examName") || "";
    const format = params.get("format") ?? "json";

    let payload: ReportPayload;

    if (isNoDbMode()) {
      payload = buildMockReport(type);
      if (format === "pdf") {
        const school = await getSchoolSettings();
        const bytes = await buildReportPdf({ ...payload, generatedBy: `${user.fullName} (${user.roleName})` }, school);
        return pdfResponse(bytes, `report-${type}.pdf`, params.get("inline") === "1");
      }
      return { report: payload, count: payload.rows.length };
    }

    if (type === "students") {
      const filters = [isNull(students.deletedAt)];
      if (classId) filters.push(eq(students.classId, classId));
      if (from) filters.push(sql`${students.admissionDate} >= ${from}`);
      if (to) filters.push(sql`${students.admissionDate} <= ${to}`);
      const rows = await db
        .select({ student: students, className: classes.name, sectionName: sections.name })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id))
        .leftJoin(sections, eq(students.sectionId, sections.id))
        .where(and(...filters))
        .orderBy(asc(students.rollNo));
      payload = {
        title: "Student Registration Report",
        subtitle: `Students registered${from || to ? ` between ${from || "start"} and ${to || "today"}` : ""}`,
        columns: ["Roll No", "Student Name", "Father Name", "Class", "Section", "Admission Date", "Contact", "Status"],
        widths: [62, 110, 110, 60, 45, 70, 70, 50],
        rows: rows.map((r) => [
          r.student.rollNo,
          r.student.fullName,
          r.student.fatherName,
          r.className ?? "-",
          r.sectionName ?? "-",
          formatDate(r.student.admissionDate),
          r.student.contactNumber ?? "-",
          r.student.status,
        ]),
        summary: [`Total students: ${rows.length}`],
      };
    } else if (type === "class_students") {
      const rows = await db
        .select({
          className: classes.name,
          total: sql<number>`count(${students.id})::int`,
          active: sql<number>`coalesce(sum(case when ${students.status} = 'Active' then 1 else 0 end), 0)::int`,
          male: sql<number>`coalesce(sum(case when ${students.gender} = 'Male' then 1 else 0 end), 0)::int`,
          female: sql<number>`coalesce(sum(case when ${students.gender} = 'Female' then 1 else 0 end), 0)::int`,
        })
        .from(classes)
        .leftJoin(students, and(eq(students.classId, classes.id), isNull(students.deletedAt)))
        .groupBy(classes.name, classes.displayOrder)
        .orderBy(asc(classes.displayOrder));
      payload = {
        title: "Class-wise Student Report",
        subtitle: "Student distribution across all classes",
        columns: ["Class", "Total Students", "Active", "Male", "Female"],
        widths: [200, 80, 80, 80, 80],
        rows: rows.map((r) => [r.className, r.total, r.active, r.male, r.female]),
        summary: [`Total students: ${rows.reduce((sum, r) => sum + r.total, 0)}`],
      };
    } else if (type === "admissions") {
      const filters = [isNull(admissions.deletedAt)];
      if (classId) filters.push(eq(admissions.classAppliedId, classId));
      if (from) filters.push(sql`${admissions.createdAt}::date >= ${from}::date`);
      if (to) filters.push(sql`${admissions.createdAt}::date <= ${to}::date`);
      const rows = await db
        .select({ admission: admissions, className: classes.name })
        .from(admissions)
        .leftJoin(classes, eq(admissions.classAppliedId, classes.id))
        .where(and(...filters))
        .orderBy(desc(admissions.id));
      payload = {
        title: "Admission Report",
        subtitle: "Admission applications with status",
        columns: ["Reference", "Student Name", "Father Name", "Class Applied", "Contact", "Applied On", "Status"],
        widths: [64, 108, 108, 70, 74, 66, 52],
        rows: rows.map((r) => [
          r.admission.reference,
          r.admission.studentName,
          r.admission.fatherName,
          r.className ?? "-",
          r.admission.contactNumber ?? "-",
          formatDate(r.admission.createdAt as unknown as string),
          r.admission.status,
        ]),
        summary: [
          `Total applications: ${rows.length}`,
          `Approved: ${rows.filter((r) => r.admission.status === "Approved").length}  |  Pending: ${
            rows.filter((r) => r.admission.status === "Pending").length
          }  |  Rejected: ${rows.filter((r) => r.admission.status === "Rejected").length}`,
        ],
      };
    } else if (type === "fee_collection") {
      const rows = await db
        .select({
          feeMonth: fees.feeMonth,
          records: sql<number>`count(*)::int`,
          billed: sql<number>`coalesce(sum(${fees.totalAmount}), 0)::int`,
          collected: sql<number>`coalesce(sum(${fees.paidAmount}), 0)::int`,
          outstanding: sql<number>`coalesce(sum(${fees.totalAmount} - ${fees.paidAmount}), 0)::int`,
        })
        .from(fees)
        .where(isNull(fees.deletedAt))
        .groupBy(fees.feeMonth)
        .orderBy(asc(fees.feeMonth));
      payload = {
        title: "Monthly Fee Collection Report",
        subtitle: "Billed versus collected amounts by fee month",
        columns: ["Fee Month", "Records", "Total Billed", "Collected", "Outstanding"],
        widths: [140, 70, 105, 105, 105],
        rows: rows.map((r) => [r.feeMonth, r.records, money(r.billed), money(r.collected), money(r.outstanding)]),
        summary: [
          `Total collected: ${money(rows.reduce((s, r) => s + r.collected, 0))}`,
          `Total outstanding: ${money(rows.reduce((s, r) => s + r.outstanding, 0))}`,
        ],
      };
    } else if (type === "pending_fees") {
      const filters = [isNull(fees.deletedAt), sql`${fees.paidAmount} < ${fees.totalAmount}`];
      if (classId) filters.push(eq(students.classId, classId));
      if (from) filters.push(sql`${fees.dueDate} >= ${from}`);
      if (to) filters.push(sql`${fees.dueDate} <= ${to}`);
      const rows = await db
        .select({ fee: fees, studentName: students.fullName, rollNo: students.rollNo, className: classes.name })
        .from(fees)
        .innerJoin(students, eq(fees.studentId, students.id))
        .leftJoin(classes, eq(students.classId, classes.id))
        .where(and(...filters))
        .orderBy(desc(fees.id))
        .limit(500);
      payload = {
        title: "Pending Fee Report",
        subtitle: "Outstanding balances by student and fee month",
        columns: ["Roll No", "Student Name", "Class", "Fee Month", "Total", "Paid", "Balance", "Due Date", "Status"],
        widths: [56, 104, 54, 78, 58, 54, 58, 62, 50],
        rows: rows.map((r) => [
          r.rollNo,
          r.studentName,
          r.className ?? "-",
          r.fee.feeMonth,
          money(r.fee.totalAmount),
          money(r.fee.paidAmount),
          money(r.fee.totalAmount - r.fee.paidAmount),
          formatDate(r.fee.dueDate),
          feeStatus(r.fee.totalAmount, r.fee.paidAmount, r.fee.dueDate),
        ]),
        summary: [`Outstanding records: ${rows.length}`, `Outstanding amount: ${money(rows.reduce((s, r) => s + (r.fee.totalAmount - r.fee.paidAmount), 0))}`],
      };
    } else if (type === "challans") {
      const filters = [isNull(challans.deletedAt)];
      if (classId) filters.push(eq(students.classId, classId));
      if (from) filters.push(sql`${challans.issueDate} >= ${from}`);
      if (to) filters.push(sql`${challans.issueDate} <= ${to}`);
      const rows = await db
        .select({
          challan: challans,
          feeMonth: fees.feeMonth,
          studentName: students.fullName,
          rollNo: students.rollNo,
          className: classes.name,
        })
        .from(challans)
        .innerJoin(fees, eq(challans.feeId, fees.id))
        .innerJoin(students, eq(challans.studentId, students.id))
        .leftJoin(classes, eq(students.classId, classes.id))
        .where(and(...filters))
        .orderBy(desc(challans.id))
        .limit(500);
      payload = {
        title: "Challan Register",
        subtitle: "Generated fee challans with serial numbers",
        columns: ["Challan No", "Serial No", "Student", "Roll No", "Class", "Fee Month", "Amount", "Issued", "Due", "Status"],
        widths: [58, 58, 92, 52, 46, 68, 56, 58, 58, 44],
        rows: rows.map((r) => [
          r.challan.challanNo,
          r.challan.serialNo,
          r.studentName,
          r.rollNo,
          r.className ?? "-",
          r.feeMonth,
          money(r.challan.totalAmount),
          formatDate(r.challan.issueDate),
          formatDate(r.challan.dueDate),
          r.challan.status,
        ]),
        summary: [`Total challans: ${rows.length}`, `Total value: ${money(rows.reduce((s, r) => s + r.challan.totalAmount, 0))}`],
      };
    } else if (type === "results") {
      const filters = [isNull(results.deletedAt)];
      if (classId) filters.push(eq(results.classId, classId));
      if (sessionId) filters.push(eq(results.sessionId, sessionId));
      if (examName) filters.push(eq(results.examName, examName));
      const rows = await db
        .select({ result: results, studentName: students.fullName, rollNo: students.rollNo, className: classes.name })
        .from(results)
        .innerJoin(students, eq(results.studentId, students.id))
        .leftJoin(classes, eq(results.classId, classes.id))
        .where(and(...filters))
        .orderBy(desc(results.id))
        .limit(500);
      payload = {
        title: "Examination Result Report",
        subtitle: "Subject totals, percentages and grades",
        columns: ["Roll No", "Student Name", "Class", "Examination", "Total", "Obtained", "%", "Grade", "Result"],
        widths: [56, 104, 52, 118, 50, 58, 48, 40, 44],
        rows: rows.map((r) => [
          r.rollNo,
          r.studentName,
          r.className ?? "-",
          r.result.examName,
          r.result.totalMarks,
          r.result.obtainedMarks,
          Number(r.result.percentage).toFixed(1),
          r.result.grade,
          r.result.status,
        ]),
        summary: [
          `Results: ${rows.length}`,
          `Passed: ${rows.filter((r) => r.result.status === "Pass").length}  |  Failed: ${
            rows.filter((r) => r.result.status === "Fail").length
          }`,
        ],
      };
    } else if (type === "class_performance") {
      const rows = await db
        .select({
          className: classes.name,
          attempts: sql<number>`count(*)::int`,
          average: sql<number>`round(avg(${results.percentage})::numeric, 1)::float8`,
          passed: sql<number>`coalesce(sum(case when ${results.status} = 'Pass' then 1 else 0 end), 0)::int`,
          highest: sql<number>`max(${results.percentage})::float8`,
        })
        .from(results)
        .leftJoin(classes, eq(results.classId, classes.id))
        .where(isNull(results.deletedAt))
        .groupBy(classes.name, classes.displayOrder)
        .orderBy(asc(classes.displayOrder));
      payload = {
        title: "Class Performance Report",
        subtitle: "Average percentage and pass rate by class",
        columns: ["Class", "Results", "Average %", "Highest %", "Passed", "Pass Rate %"],
        widths: [140, 70, 80, 80, 70, 80],
        rows: rows.map((r) => [
          r.className ?? "-",
          r.attempts,
          r.average ?? 0,
          r.highest ?? 0,
          r.passed,
          r.attempts ? Math.round((r.passed / r.attempts) * 100) : 0,
        ]),
        summary: [`Classes covered: ${rows.length}`],
      };
    } else if (type === "timetable") {
      const rows = await db
        .select({
          timetable: classTimetables,
          className: classes.name,
          sessionName: academicSessions.name,
          author: users.fullName,
        })
        .from(classTimetables)
        .leftJoin(classes, eq(classTimetables.classId, classes.id))
        .leftJoin(academicSessions, eq(classTimetables.sessionId, academicSessions.id))
        .leftJoin(users, eq(classTimetables.generatedBy, users.id))
        .where(isNull(classTimetables.deletedAt))
        .orderBy(desc(classTimetables.id))
        .limit(200);
      payload = {
        title: "Timetable Report",
        subtitle: "All generated class timetables",
        columns: ["Timetable", "Class", "Session", "Generated On", "Generated By", "Status", "Notes"],
        widths: [130, 60, 66, 74, 84, 52, 49],
        rows: rows.map((r) => [
          r.timetable.name,
          r.className ?? "-",
          r.sessionName ?? "-",
          formatDate(r.timetable.generatedAt as unknown as string),
          r.author ?? "-",
          r.timetable.status,
          `${(r.timetable.warnings ?? []).length} note(s)`,
        ]),
        summary: [`Total timetables: ${rows.length}`],
      };
    } else {
      throw new ApiError(400, "Unknown report type.");
    }

    if (format === "pdf") {
      const school = await getSchoolSettings();
      const bytes = await buildReportPdf({ ...payload, generatedBy: `${user.fullName} (${user.roleName})` }, school);
      return pdfResponse(bytes, `report-${type}.pdf`, params.get("inline") === "1");
    }

    return { report: payload, count: payload.rows.length };
  });
}
