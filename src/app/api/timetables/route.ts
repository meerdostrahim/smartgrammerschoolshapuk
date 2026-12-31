import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classTimetables, classes, periods, subjects, timetableEntries, timetableSettings } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson, searchParamsOf } from "@/lib/http";
import { generateTimetable, subjectLoadSummary } from "@/lib/timetable";
import { timetableGenerateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("timetable.view");
    const params = searchParamsOf(req);

    if (isNoDbMode()) {
      const store = getMockStore();
      if (params.get("list") === "1") {
        return {
          timetables: store.timetables.map((t) => ({
            ...t,
            className: store.classes.find((c) => c.id === t.classId)?.name ?? null,
            sessionName: store.sessions.find((s) => s.id === t.sessionId)?.name ?? null,
          })),
        };
      }
      const classId = Number(params.get("classId") ?? 0);
      if (!classId) throw new ApiError(400, "classId is required.");
      const subjectRows = store.subjects.filter((s) => s.classId === classId);
      const timetable = store.timetables.find((t) => t.classId === classId) ?? null;
      const entries = timetable?.entries ?? [];
      return {
        timetable,
        setting: store.timetableSetting,
        periods: store.periods,
        days: store.timetableSetting.workingDays,
        subjects: subjectRows,
        entries,
        summary: subjectLoadSummary(
          entries.map((e) => ({ subjectId: e.subjectId, day: e.day })),
          subjectRows.map((s) => ({
            id: s.id,
            name: s.name,
            weeklyPeriods: s.weeklyPeriods,
            maxPerDay: s.maxPerDay,
          })),
        ),
      };
    }

    if (params.get("list") === "1") {
      const rows = await db
        .select({
          timetable: classTimetables,
          className: classes.name,
          sessionName: academicSessions.name,
        })
        .from(classTimetables)
        .leftJoin(classes, eq(classTimetables.classId, classes.id))
        .leftJoin(academicSessions, eq(classTimetables.sessionId, academicSessions.id))
        .where(isNull(classTimetables.deletedAt))
        .orderBy(desc(classTimetables.id))
        .limit(200);
      return {
        timetables: rows.map((r) => ({ ...r.timetable, className: r.className, sessionName: r.sessionName })),
      };
    }

    const classId = Number(params.get("classId") ?? 0);
    if (!classId) throw new ApiError(400, "classId is required.");
    const sessionId = Number(params.get("sessionId") ?? 0);

    const setting = (await db.select().from(timetableSettings).limit(1))[0] ?? null;
    const periodRows = setting
      ? await db.select().from(periods).where(eq(periods.settingId, setting.id)).orderBy(asc(periods.sequence))
      : [];
    const subjectRows = await db
      .select()
      .from(subjects)
      .where(eq(subjects.classId, classId))
      .orderBy(asc(subjects.name));

    const filters = [eq(classTimetables.classId, classId), isNull(classTimetables.deletedAt)];
    if (sessionId > 0) filters.push(eq(classTimetables.sessionId, sessionId));
    const timetable = (await db
      .select()
      .from(classTimetables)
      .where(and(...filters))
      .orderBy(desc(classTimetables.id))
      .limit(1))[0];

    const entries = timetable
      ? await db.select().from(timetableEntries).where(eq(timetableEntries.timetableId, timetable.id))
      : [];

    return {
      timetable: timetable ?? null,
      setting,
      periods: periodRows,
      days: setting?.workingDays ?? [],
      subjects: subjectRows,
      entries,
      summary: subjectLoadSummary(
        entries.map((e) => ({ subjectId: e.subjectId, day: e.day })),
        subjectRows.map((s) => ({
          id: s.id,
          name: s.name,
          weeklyPeriods: s.weeklyPeriods,
          maxPerDay: s.maxPerDay,
        })),
      ),
    };
  });
}

/** Runs the constraint-based generator and persists a new timetable version. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("timetable.generate");
    const body = await readJson(req, timetableGenerateSchema);

    const classRow = (await db.select().from(classes).where(eq(classes.id, body.classId)).limit(1))[0];
    if (!classRow) throw new ApiError(400, "Selected class does not exist.");

    const setting = (await db.select().from(timetableSettings).limit(1))[0];
    if (!setting) {
      throw new ApiError(400, "Timetable settings have not been configured yet. Ask the Super Admin to configure days, periods and breaks.");
    }
    const periodRows = await db
      .select()
      .from(periods)
      .where(eq(periods.settingId, setting.id))
      .orderBy(asc(periods.sequence));
    if (!periodRows.some((p) => !p.isBreak)) throw new ApiError(400, "No teaching periods are configured.");

    const subjectRows = await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.classId, body.classId), eq(subjects.isActive, true)));
    if (!subjectRows.length) {
      throw new ApiError(400, `No active subjects are configured for ${classRow.name}. Add subjects with weekly periods first.`);
    }

    const sessionId = body.sessionId ?? setting.sessionId ?? null;
    const generated = generateTimetable(
      setting.workingDays,
      periodRows.map((p) => ({
        id: p.id,
        sequence: p.sequence,
        label: p.label,
        isBreak: p.isBreak,
        periodNumber: p.periodNumber,
      })),
      subjectRows.map((s) => ({ id: s.id, name: s.name, weeklyPeriods: s.weeklyPeriods, maxPerDay: s.maxPerDay })),
      body.classId + Date.now() % 997,
    );

    // archive earlier versions of the same class/session so the newest is always active
    await db
      .update(classTimetables)
      .set({ status: "Archived" })
      .where(
        and(
          eq(classTimetables.classId, body.classId),
          sessionId ? eq(classTimetables.sessionId, sessionId) : isNull(classTimetables.sessionId),
          isNull(classTimetables.deletedAt),
          ne(classTimetables.status, "Archived"),
        ),
      );

    const [created] = await db
      .insert(classTimetables)
      .values({
        classId: body.classId,
        sessionId,
        settingId: setting.id,
        name: body.name ?? `${classRow.name} Timetable`,
        status: "Published",
        warnings: generated.warnings,
        generatedBy: user.id,
      })
      .returning();

    if (generated.entries.length) {
      await db.insert(timetableEntries).values(
        generated.entries.map((e) => ({
          timetableId: created!.id,
          day: e.day,
          periodId: e.periodId,
          subjectId: e.subjectId,
          label: e.label,
        })),
      );
    }

    await logActivity({
      user,
      action: "TIMETABLE_GENERATED",
      entity: "timetables",
      entityId: created!.id,
      description: `Generated timetable for ${classRow.name}: ${generated.placedPeriods}/${generated.requiredPeriods} required periods placed, ${generated.unfilledSlots} free periods.`,
    });

    const entries = await db.select().from(timetableEntries).where(eq(timetableEntries.timetableId, created!.id));
    return {
      timetable: created,
      entries,
      warnings: generated.warnings,
      stats: {
        requiredPeriods: generated.requiredPeriods,
        availableSlots: generated.availableSlots,
        placedPeriods: generated.placedPeriods,
        unfilledSlots: generated.unfilledSlots,
      },
    };
  });
}
