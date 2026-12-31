import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classes, resultSubjects, results, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { getGradingRules } from "@/lib/settings";
import { computeResult, gradeFor } from "@/lib/utils";
import { resultUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function loadResult(id: number) {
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
    .where(and(eq(results.id, id), isNull(results.deletedAt)))
    .limit(1);
  if (!rows[0]) return null;
  const subjectsRows = await db.select().from(resultSubjects).where(eq(resultSubjects.resultId, id));
  return {
    ...rows[0].result,
    studentName: rows[0].studentName,
    rollNo: rows[0].rollNo,
    fatherName: rows[0].fatherName,
    className: rows[0].className,
    sectionName: rows[0].sectionName,
    sessionName: rows[0].sessionName,
    subjects: subjectsRows,
  };
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("results.view");
    const { id } = await ctx.params;
    if (isNoDbMode()) {
      const store = getMockStore();
      const r = store.results.find((x) => x.id === Number(id));
      if (!r) throw new ApiError(404, "Result not found.");
      const st = store.students.find((s) => s.id === r.studentId);
      return {
        result: {
          ...r,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
          fatherName: st?.fatherName ?? "-",
          className: store.classes.find((c) => c.id === r.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === r.sectionId)?.name ?? null,
          sessionName: store.sessions.find((ses) => ses.id === r.sessionId)?.name ?? null,
        },
      };
    }
    const result = await loadResult(Number(id));
    if (!result) throw new ApiError(404, "Result not found.");
    return { result };
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("results.edit");
    const { id } = await ctx.params;
    const resultId = Number(id);
    const existing = (await db
      .select()
      .from(results)
      .where(and(eq(results.id, resultId), isNull(results.deletedAt)))
      .limit(1))[0];
    if (!existing) throw new ApiError(404, "Result not found.");

    const body = await readJson(req, resultUpdateSchema);
    const rules = await getGradingRules();
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.examName !== undefined) updates.examName = body.examName;
    if (body.examDate !== undefined) updates.examDate = body.examDate;
    if (body.sessionId !== undefined) updates.sessionId = body.sessionId;
    if (body.remarks !== undefined) updates.remarks = body.remarks;

    let subjects = await db.select().from(resultSubjects).where(eq(resultSubjects.resultId, resultId));

    if (body.subjects) {
      for (const subject of body.subjects) {
        if (subject.obtainedMarks > subject.totalMarks) {
          throw new ApiError(400, `Obtained marks cannot exceed total marks for "${subject.subjectName}".`);
        }
      }
      await db.delete(resultSubjects).where(eq(resultSubjects.resultId, resultId));
      await db.insert(resultSubjects).values(
        body.subjects.map((s) => ({
          resultId,
          subjectName: s.subjectName,
          totalMarks: s.totalMarks,
          obtainedMarks: s.obtainedMarks,
          grade: gradeFor(s.totalMarks > 0 ? (s.obtainedMarks / s.totalMarks) * 100 : 0, rules),
        })),
      );
      subjects = await db.select().from(resultSubjects).where(eq(resultSubjects.resultId, resultId));
    }

    const computed = computeResult(
      subjects.map((s) => ({ totalMarks: s.totalMarks, obtainedMarks: s.obtainedMarks })),
      rules,
    );
    Object.assign(updates, {
      totalMarks: computed.totalMarks,
      obtainedMarks: computed.obtainedMarks,
      percentage: computed.percentage,
      grade: computed.grade,
      status: computed.status,
    });

    await db.update(results).set(updates).where(eq(results.id, resultId));

    await logActivity({
      user,
      action: "RESULT_UPDATED",
      entity: "results",
      entityId: resultId,
      description: `Updated result #${resultId}: ${computed.percentage}% (${computed.grade}).`,
    });

    return { result: await loadResult(resultId) };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("results.delete");
    const { id } = await ctx.params;
    const resultId = Number(id);
    const existing = (await db
      .select()
      .from(results)
      .where(and(eq(results.id, resultId), isNull(results.deletedAt)))
      .limit(1))[0];
    if (!existing) throw new ApiError(404, "Result not found.");

    await db.update(results).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(results.id, resultId));
    await logActivity({
      user,
      action: "RESULT_DELETED",
      entity: "results",
      entityId: resultId,
      description: `Deleted result #${resultId} (${existing.examName}).`,
    });
    return { ok: true };
  });
}
