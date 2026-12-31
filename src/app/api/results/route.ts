import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classes, resultSubjects, results, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, paging, readJson, searchParamsOf } from "@/lib/http";
import { getGradingRules } from "@/lib/settings";
import { computeResult, gradeFor } from "@/lib/utils";
import { resultSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("results.view");
    const params = searchParamsOf(req);
    const { page, pageSize, offset } = paging(params, 10);
    const q = params.get("q")?.trim();
    const classId = Number(params.get("classId") ?? 0);
    const examName = params.get("examName");
    const sessionId = Number(params.get("sessionId") ?? 0);

    if (isNoDbMode()) {
      const store = getMockStore();
      let rows = store.results.map((r) => {
        const st = store.students.find((s) => s.id === r.studentId);
        return {
          ...r,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
          className: store.classes.find((c) => c.id === r.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === r.sectionId)?.name ?? null,
          sessionName: store.sessions.find((ses) => ses.id === r.sessionId)?.name ?? null,
        };
      });
      if (q) {
        const ql = q.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.studentName.toLowerCase().includes(ql) ||
            r.rollNo.toLowerCase().includes(ql) ||
            r.examName.toLowerCase().includes(ql),
        );
      }
      if (classId > 0) rows = rows.filter((r) => r.classId === classId);
      if (examName && examName !== "all") rows = rows.filter((r) => r.examName === examName);
      if (sessionId > 0) rows = rows.filter((r) => r.sessionId === sessionId);
      const total = rows.length;
      const exams = [...new Set(store.results.map((r) => r.examName))];
      return {
        items: rows.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
        exams,
      };
    }

    const filters = [isNull(results.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      filters.push(or(ilike(students.fullName, like), ilike(students.rollNo, like), ilike(results.examName, like))!);
    }
    if (classId > 0) filters.push(eq(results.classId, classId));
    if (examName && examName !== "all") filters.push(eq(results.examName, examName));
    if (sessionId > 0) filters.push(eq(results.sessionId, sessionId));
    const where = and(...filters);

    const [rows, totalRow, examRows] = await Promise.all([
      db
        .select({
          result: results,
          studentName: students.fullName,
          rollNo: students.rollNo,
          className: classes.name,
          sectionName: sections.name,
          sessionName: academicSessions.name,
        })
        .from(results)
        .innerJoin(students, eq(results.studentId, students.id))
        .leftJoin(classes, eq(results.classId, classes.id))
        .leftJoin(sections, eq(results.sectionId, sections.id))
        .leftJoin(academicSessions, eq(results.sessionId, academicSessions.id))
        .where(where)
        .orderBy(desc(results.id))
        .limit(pageSize)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(results)
        .innerJoin(students, eq(results.studentId, students.id))
        .where(where),
      db.selectDistinct({ examName: results.examName }).from(results).where(isNull(results.deletedAt)),
    ]);

    const total = totalRow[0]?.count ?? 0;
    return {
      items: rows.map((r) => ({
        ...r.result,
        studentName: r.studentName,
        rollNo: r.rollNo,
        className: r.className,
        sectionName: r.sectionName,
        sessionName: r.sessionName,
      })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      exams: examRows.map((e) => e.examName),
    };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("results.add");
    const body = await readJson(req, resultSchema);

    const student = (await db
      .select()
      .from(students)
      .where(and(eq(students.id, body.studentId), isNull(students.deletedAt)))
      .limit(1))[0];
    if (!student) throw new ApiError(400, "Selected student does not exist.");

    for (const subject of body.subjects) {
      if (subject.obtainedMarks > subject.totalMarks) {
        throw new ApiError(400, `Obtained marks cannot exceed total marks for "${subject.subjectName}".`);
      }
      if (subject.totalMarks <= 0) {
        throw new ApiError(400, `Total marks must be greater than zero for "${subject.subjectName}".`);
      }
    }

    const rules = await getGradingRules();
    const computed = computeResult(body.subjects, rules);

    const [created] = await db
      .insert(results)
      .values({
        studentId: body.studentId,
        sessionId: body.sessionId ?? null,
        classId: student.classId,
        sectionId: student.sectionId,
        examName: body.examName,
        examDate: body.examDate ?? new Date().toISOString().slice(0, 10),
        totalMarks: computed.totalMarks,
        obtainedMarks: computed.obtainedMarks,
        percentage: computed.percentage,
        grade: computed.grade,
        status: computed.status,
        remarks: body.remarks,
        createdBy: user.id,
      })
      .returning();

    await db.insert(resultSubjects).values(
      body.subjects.map((s) => ({
        resultId: created!.id,
        subjectName: s.subjectName,
        totalMarks: s.totalMarks,
        obtainedMarks: s.obtainedMarks,
        grade: gradeFor(s.totalMarks > 0 ? (s.obtainedMarks / s.totalMarks) * 100 : 0, rules),
      })),
    );

    await logActivity({
      user,
      action: "RESULT_CREATED",
      entity: "results",
      entityId: created!.id,
      description: `Entered ${body.examName} result for ${student.fullName} (${student.rollNo}) - ${computed.percentage}% (${computed.grade}).`,
    });

    return { result: created };
  });
}
