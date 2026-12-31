import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classTimetables, classes, periods, subjects, timetableEntries, timetableSettings } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, searchParamsOf } from "@/lib/http";
import { buildTimetablePdf, pdfResponse } from "@/lib/pdf";
import { getSchoolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("timetable.view");
    const { id } = await ctx.params;
    const timetableId = Number(id);

    const rows = await db
      .select({ timetable: classTimetables, className: classes.name, sessionName: academicSessions.name })
      .from(classTimetables)
      .leftJoin(classes, eq(classTimetables.classId, classes.id))
      .leftJoin(academicSessions, eq(classTimetables.sessionId, academicSessions.id))
      .where(and(eq(classTimetables.id, timetableId), isNull(classTimetables.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, "Timetable not found.");

    const setting = (await db.select().from(timetableSettings).limit(1))[0];
    const periodRows = setting
      ? await db.select().from(periods).where(eq(periods.settingId, setting.id)).orderBy(asc(periods.sequence))
      : [];
    const subjectRows = await db.select().from(subjects).where(eq(subjects.classId, row.timetable.classId));
    const entries = await db.select().from(timetableEntries).where(eq(timetableEntries.timetableId, timetableId));

    const days = setting?.workingDays ?? [];
    const subjectName = (id: number | null) => subjectRows.find((s) => s.id === id)?.name ?? "";

    const tableRows = periodRows.map((period) => {
      const cells: Record<string, string> = {};
      for (const day of days) {
        if (period.isBreak) {
          cells[day] = period.label;
          continue;
        }
        const entry = entries.find((e) => e.periodId === period.id && e.day === day);
        cells[day] = entry?.subjectId ? (entry.label ?? subjectName(entry.subjectId)) : "-";
      }
      return {
        label: period.label,
        time: `${period.startTime} - ${period.endTime}`,
        isBreak: period.isBreak,
        cells,
      };
    });

    const school = await getSchoolSettings();
    const bytes = await buildTimetablePdf(
      {
        className: row.className ?? "Class",
        sessionName: row.sessionName,
        days,
        rows: tableRows,
        warnings: row.timetable.warnings ?? [],
      },
      school,
    );
    const inline = searchParamsOf(req).get("inline") === "1";
    return pdfResponse(bytes, `timetable-${(row.className ?? "class").replace(/\s+/g, "-").toLowerCase()}.pdf`, inline);
  });
}
