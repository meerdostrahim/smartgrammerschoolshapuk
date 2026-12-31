import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classes, resultSubjects, results, sections, students } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, searchParamsOf } from "@/lib/http";
import { buildResultCardPdf, pdfResponse } from "@/lib/pdf";
import { getGradingRules, getSchoolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("results.view");
    const { id } = await ctx.params;
    const resultId = Number(id);
    const rows = await db
      .select({
        result: results,
        studentName: students.fullName,
        rollNo: students.rollNo,
        fatherName: students.fatherName,
        className: classes.name,
        sectionName: sections.name,
        sessionName: academicSessions.name,
      })
      .from(results)
      .innerJoin(students, eq(results.studentId, students.id))
      .leftJoin(classes, eq(results.classId, classes.id))
      .leftJoin(sections, eq(results.sectionId, sections.id))
      .leftJoin(academicSessions, eq(results.sessionId, academicSessions.id))
      .where(and(eq(results.id, resultId), isNull(results.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, "Result not found.");
    const subjectsRows = await db.select().from(resultSubjects).where(eq(resultSubjects.resultId, resultId));

    const [school, grading] = await Promise.all([getSchoolSettings(), getGradingRules()]);
    const bytes = await buildResultCardPdf(
      {
        examName: row.result.examName,
        examDate: row.result.examDate,
        sessionName: row.sessionName,
        studentName: row.studentName,
        rollNo: row.rollNo,
        fatherName: row.fatherName,
        className: row.className ?? "-",
        sectionName: row.sectionName ?? "-",
        totalMarks: row.result.totalMarks,
        obtainedMarks: row.result.obtainedMarks,
        percentage: Number(row.result.percentage),
        grade: row.result.grade,
        status: row.result.status,
        remarks: row.result.remarks,
        subjects: subjectsRows.map((s) => ({
          subjectName: s.subjectName,
          totalMarks: s.totalMarks,
          obtainedMarks: s.obtainedMarks,
          grade: s.grade,
        })),
        grading,
      },
      school,
    );
    const inline = searchParamsOf(req).get("inline") === "1";
    return pdfResponse(bytes, `result-card-${row.rollNo}-${resultId}.pdf`, inline);
  });
}
