import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { subjects, timetableEntries } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { subjectUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("timetable.configure");
    const { id } = await ctx.params;
    const subjectId = Number(id);
    const existing = (await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1))[0];
    if (!existing) throw new ApiError(404, "Subject not found.");

    const body = await readJson(req, subjectUpdateSchema);
    const [updated] = await db
      .update(subjects)
      .set({
        name: body.name ?? existing.name,
        classId: body.classId ?? existing.classId,
        weeklyPeriods: body.weeklyPeriods ?? existing.weeklyPeriods,
        maxPerDay: body.maxPerDay ?? existing.maxPerDay,
        isActive: body.isActive ?? existing.isActive,
      })
      .where(eq(subjects.id, subjectId))
      .returning();

    await logActivity({
      user,
      action: "SUBJECT_UPDATED",
      entity: "subjects",
      entityId: subjectId,
      description: `Updated subject ${updated!.name} (${updated!.weeklyPeriods} periods/week).`,
    });
    return { subject: updated };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("timetable.configure");
    const { id } = await ctx.params;
    const subjectId = Number(id);
    const existing = (await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1))[0];
    if (!existing) throw new ApiError(404, "Subject not found.");

    const [used] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(timetableEntries)
      .where(eq(timetableEntries.subjectId, subjectId));
    if ((used?.count ?? 0) > 0) {
      throw new ApiError(
        409,
        `"${existing.name}" is used in a generated timetable. Deactivate the subject instead, or regenerate the timetable first.`,
      );
    }

    await db.delete(subjects).where(eq(subjects.id, subjectId));
    await logActivity({
      user,
      action: "SUBJECT_DELETED",
      entity: "subjects",
      entityId: subjectId,
      description: `Deleted subject ${existing.name}.`,
    });
    return { ok: true };
  });
}
