import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classTimetables, classes, periods, subjects, timetableEntries, timetableSettings } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { subjectLoadSummary } from "@/lib/timetable";
import { timetableEntryUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function loadTimetable(id: number) {
  const rows = await db
    .select({ timetable: classTimetables, className: classes.name, sessionName: academicSessions.name })
    .from(classTimetables)
    .leftJoin(classes, eq(classTimetables.classId, classes.id))
    .leftJoin(academicSessions, eq(classTimetables.sessionId, academicSessions.id))
    .where(and(eq(classTimetables.id, id), isNull(classTimetables.deletedAt)))
    .limit(1);
  if (!rows[0]) return null;
  return { ...rows[0].timetable, className: rows[0].className, sessionName: rows[0].sessionName };
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("timetable.view");
    const { id } = await ctx.params;
    const timetable = await loadTimetable(Number(id));
    if (!timetable) throw new ApiError(404, "Timetable not found.");

    const setting = (await db.select().from(timetableSettings).limit(1))[0] ?? null;
    const periodRows = setting
      ? await db.select().from(periods).where(eq(periods.settingId, setting.id)).orderBy(asc(periods.sequence))
      : [];
    const subjectRows = await db.select().from(subjects).where(eq(subjects.classId, timetable.classId)).orderBy(asc(subjects.name));
    const entries = await db.select().from(timetableEntries).where(eq(timetableEntries.timetableId, timetable.id));

    return {
      timetable,
      periods: periodRows,
      days: setting?.workingDays ?? [],
      subjects: subjectRows,
      entries,
      summary: subjectLoadSummary(
        entries.map((e) => ({ subjectId: e.subjectId, day: e.day })),
        subjectRows.map((s) => ({ id: s.id, name: s.name, weeklyPeriods: s.weeklyPeriods, maxPerDay: s.maxPerDay })),
      ),
    };
  });
}

/** Manual editing of a generated timetable (breaks are always rejected). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("timetable.edit");
    const { id } = await ctx.params;
    const timetableId = Number(id);
    const timetable = await loadTimetable(timetableId);
    if (!timetable) throw new ApiError(404, "Timetable not found.");

    const body = await readJson(req, timetableEntryUpdateSchema);
    const setting = (await db.select().from(timetableSettings).limit(1))[0];
    if (!setting) throw new ApiError(400, "Timetable settings are missing.");
    const periodRows = await db.select().from(periods).where(eq(periods.settingId, setting.id));
    const periodMap = new Map(periodRows.map((p) => [p.id, p]));
    const subjectRows = await db.select().from(subjects).where(eq(subjects.classId, timetable.classId));
    const subjectMap = new Map(subjectRows.map((s) => [s.id, s]));

    const cleaned = new Map<string, { day: string; periodId: number; subjectId: number | null; label: string | null }>();
    for (const entry of body.entries) {
      if (!setting.workingDays.includes(entry.day)) {
        throw new ApiError(400, `${entry.day} is not a configured working day.`);
      }
      const period = periodMap.get(entry.periodId);
      if (!period) throw new ApiError(400, "Unknown period in the submitted grid.");
      if (period.isBreak) throw new ApiError(400, `A subject cannot be assigned to the ${period.label}.`);
      let label: string | null = null;
      if (entry.subjectId != null) {
        const subject = subjectMap.get(entry.subjectId);
        if (!subject) throw new ApiError(400, "A subject that does not belong to this class was submitted.");
        label = subject.name;
      }
      cleaned.set(`${entry.day}|${entry.periodId}`, {
        day: entry.day,
        periodId: entry.periodId,
        subjectId: entry.subjectId ?? null,
        label,
      });
    }

    await db.delete(timetableEntries).where(eq(timetableEntries.timetableId, timetableId));
    if (cleaned.size) {
      await db.insert(timetableEntries).values(
        [...cleaned.values()].map((e) => ({ ...e, timetableId })),
      );
    }

    const entries = await db.select().from(timetableEntries).where(eq(timetableEntries.timetableId, timetableId));
    const teachingPeriods = periodRows.filter((p) => !p.isBreak);
    const totalSlots = setting.workingDays.length * teachingPeriods.length;
    const assigned = entries.filter((e) => e.subjectId != null).length;

    const warnings: string[] = [];
    if (totalSlots - assigned > 0) warnings.push(`${totalSlots - assigned} period(s) are currently free / unassigned.`);
    for (const s of subjectRows.filter((x) => x.isActive)) {
      const scheduled = entries.filter((e) => e.subjectId === s.id).length;
      if (scheduled < s.weeklyPeriods) {
        warnings.push(`${s.name}: ${s.weeklyPeriods - scheduled} required period(s) are not scheduled yet.`);
      } else if (scheduled > s.weeklyPeriods) {
        warnings.push(`${s.name}: scheduled ${scheduled} periods, which exceeds the weekly requirement of ${s.weeklyPeriods}.`);
      }
    }

    await db
      .update(classTimetables)
      .set({ warnings, generatedAt: new Date() })
      .where(eq(classTimetables.id, timetableId));

    await logActivity({
      user,
      action: "TIMETABLE_EDITED",
      entity: "timetables",
      entityId: timetableId,
      description: `Manually adjusted ${timetable.className} timetable (${assigned} of ${totalSlots} slots assigned).`,
    });

    return {
      timetable: await loadTimetable(timetableId),
      entries,
      warnings,
      summary: subjectLoadSummary(
        entries.map((e) => ({ subjectId: e.subjectId, day: e.day })),
        subjectRows.map((s) => ({ id: s.id, name: s.name, weeklyPeriods: s.weeklyPeriods, maxPerDay: s.maxPerDay })),
      ),
    };
  });
}

/** Super Admin only - delete a generated timetable (soft delete). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("timetable.delete");
    const { id } = await ctx.params;
    const timetableId = Number(id);
    const timetable = await loadTimetable(timetableId);
    if (!timetable) throw new ApiError(404, "Timetable not found.");

    await db
      .update(classTimetables)
      .set({ deletedAt: new Date(), status: "Deleted" })
      .where(eq(classTimetables.id, timetableId));

    await logActivity({
      user,
      action: "TIMETABLE_DELETED",
      entity: "timetables",
      entityId: timetableId,
      description: `Deleted timetable "${timetable.name}" for ${timetable.className}.`,
    });
    return { ok: true };
  });
}
