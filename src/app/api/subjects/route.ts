import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, subjects } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson, searchParamsOf } from "@/lib/http";
import { subjectSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("timetable.view");
    const params = searchParamsOf(req);
    const classId = Number(params.get("classId") ?? 0);
    if (isNoDbMode()) {
      const store = getMockStore();
      const rows = classId > 0 ? store.subjects.filter((s) => s.classId === classId) : store.subjects;
      return {
        subjects: rows.map((s) => ({
          ...s,
          className: store.classes.find((c) => c.id === s.classId)?.name ?? null,
        })),
      };
    }
    const rows = await db
      .select({ subject: subjects, className: classes.name })
      .from(subjects)
      .leftJoin(classes, eq(subjects.classId, classes.id))
      .where(classId > 0 ? eq(subjects.classId, classId) : undefined)
      .orderBy(asc(subjects.classId), asc(subjects.name));
    return { subjects: rows.map((r) => ({ ...r.subject, className: r.className })) };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("timetable.configure");
    const body = await readJson(req, subjectSchema);
    const classRow = (await db.select().from(classes).where(eq(classes.id, body.classId)).limit(1))[0];
    if (!classRow) throw new ApiError(400, "Selected class does not exist.");

    const existing = await db
      .select({ id: subjects.id })
      .from(subjects)
      .where(and(eq(subjects.classId, body.classId), eq(subjects.name, body.name)))
      .limit(1);
    if (existing[0]) throw new ApiError(409, `"${body.name}" already exists for ${classRow.name}.`);

    const [created] = await db.insert(subjects).values(body).returning();
    await logActivity({
      user,
      action: "SUBJECT_CREATED",
      entity: "subjects",
      entityId: created!.id,
      description: `Added subject ${body.name} to ${classRow.name} (${body.weeklyPeriods} periods/week).`,
    });
    return { subject: created };
  });
}
