import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { periods, timetableSettings } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { handle, logActivity, readJson } from "@/lib/http";
import { buildPeriodRows } from "@/lib/timetable";
import { timetableSettingsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requirePermission("timetable.view");
    if (isNoDbMode()) {
      const store = getMockStore();
      return { setting: store.timetableSetting, periods: store.periods };
    }
    const rows = await db.select().from(timetableSettings).limit(1);
    const setting = rows[0] ?? null;
    const periodRows = setting
      ? await db.select().from(periods).where(eq(periods.settingId, setting.id)).orderBy(asc(periods.sequence))
      : [];
    return { setting, periods: periodRows };
  });
}

/** Super Admin only - configure academic days, periods, timings and breaks. */
export async function PUT(req: Request) {
  return handle(async () => {
    const user = await requirePermission("timetable.configure");
    const body = await readJson(req, timetableSettingsSchema);

    const existing = (await db.select().from(timetableSettings).limit(1))[0];
    let settingId: number;

    if (existing) {
      await db
        .update(timetableSettings)
        .set({
          sessionId: body.sessionId ?? existing.sessionId,
          workingDays: body.workingDays,
          periodsPerDay: body.periodsPerDay,
          periodStartTime: body.periodStartTime,
          periodMinutes: body.periodMinutes,
          breaks: body.breaks,
          updatedAt: new Date(),
          updatedBy: user.id,
        })
        .where(eq(timetableSettings.id, existing.id));
      settingId = existing.id;
      // Period rows define the grid, so they are rebuilt from the new configuration.
      await db.delete(periods).where(eq(periods.settingId, settingId));
    } else {
      const [created] = await db
        .insert(timetableSettings)
        .values({
          sessionId: body.sessionId ?? null,
          workingDays: body.workingDays,
          periodsPerDay: body.periodsPerDay,
          periodStartTime: body.periodStartTime,
          periodMinutes: body.periodMinutes,
          breaks: body.breaks,
          updatedBy: user.id,
        })
        .returning();
      settingId = created!.id;
    }

    const rows = buildPeriodRows({
      periodsPerDay: body.periodsPerDay,
      periodStartTime: body.periodStartTime,
      periodMinutes: body.periodMinutes,
      breaks: body.breaks,
    });
    await db.insert(periods).values(rows.map((r) => ({ ...r, settingId })));

    await logActivity({
      user,
      action: "TIMETABLE_CONFIGURED",
      entity: "timetable_settings",
      entityId: settingId,
      description: `Timetable configured: ${body.workingDays.length} working days, ${body.periodsPerDay} periods/day, ${body.breaks.length} breaks.`,
    });

    const setting = (await db.select().from(timetableSettings).where(eq(timetableSettings.id, settingId)).limit(1))[0];
    const periodRows = await db.select().from(periods).where(eq(periods.settingId, settingId)).orderBy(asc(periods.sequence));
    return { setting, periods: periodRows };
  });
}
