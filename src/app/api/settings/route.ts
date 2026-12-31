import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, classes, gradingRules, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission, requireUser } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { getGradingRules, getSchoolSettings, setSetting } from "@/lib/settings";
import { settingsUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireUser();
    if (isNoDbMode()) {
      const store = getMockStore();
      return {
        school: store.school,
        grading: store.grading,
        classes: store.classes.map((c) => ({
          ...c,
          studentCount: store.students.filter((s) => s.classId === c.id).length,
        })),
        sections: store.sections,
        sessions: store.sessions,
      };
    }
    const [school, grading, classRows, sectionRows, sessionRows] = await Promise.all([
      getSchoolSettings(),
      getGradingRules(),
      db.select().from(classes).orderBy(asc(classes.displayOrder)),
      db.select().from(sections).orderBy(asc(sections.name)),
      db.select().from(academicSessions).orderBy(asc(academicSessions.id)),
    ]);
    const counts = await db
      .select({ classId: students.classId, count: sql<number>`count(*)::int` })
      .from(students)
      .groupBy(students.classId);

    return {
      school,
      grading,
      classes: classRows.map((c) => ({
        ...c,
        studentCount: counts.find((x) => x.classId === c.id)?.count ?? 0,
      })),
      sections: sectionRows,
      sessions: sessionRows,
    };
  });
}

/** Super Admin only - school profile, branding, grading, classes, sections and sessions. */
export async function PUT(req: Request) {
  return handle(async () => {
    const user = await requirePermission("settings.manage");
    if (isNoDbMode()) {
      const raw = (await req.json()) as {
        classFees?: { id: number; monthlyFee: number }[];
      };
      const store = getMockStore();
      const messages: string[] = [];
      if (Array.isArray(raw.classFees)) {
        for (const item of raw.classFees) {
          const cls = store.classes.find((c) => c.id === Number(item.id));
          if (cls && Number.isFinite(Number(item.monthlyFee)) && Number(item.monthlyFee) >= 0) {
            cls.monthlyFee = Math.round(Number(item.monthlyFee));
          }
        }
        messages.push("Class fee structure updated");
      }
      if (!messages.length) throw new ApiError(400, "Nothing to update.");
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "SETTINGS_UPDATED",
        description: messages.join("; "),
        createdAt: new Date().toISOString(),
      });
      return { ok: true, messages, classes: store.classes };
    }
    const body = await readJson(req, settingsUpdateSchema);
    const messages: string[] = [];

    if (body.school) {
      const current = await getSchoolSettings();
      const merged = { ...current, ...body.school };
      if (!merged.logoUrl) merged.logoUrl = current.logoUrl;
      await setSetting("school", merged);
      messages.push("School profile updated");
    }

    if (body.grading) {
      if (body.grading.length < 2) throw new ApiError(400, "At least two grading bands are required.");
      await db.delete(gradingRules);
      await db.insert(gradingRules).values(
        body.grading.map((g, index) => ({
          grade: g.grade,
          minPercentage: g.minPercentage,
          maxPercentage: g.maxPercentage,
          remarks: g.remarks ?? null,
          sortOrder: index,
        })),
      );
      messages.push("Grading rules updated");
    }

    if (body.addClass) {
      const [created] = await db.insert(classes).values({ name: body.addClass.name }).returning();
      messages.push(`Class "${created!.name}" added`);
    }

    if (body.addSection) {
      const classRow = (await db.select().from(classes).where(eq(classes.id, body.addSection.classId)).limit(1))[0];
      if (!classRow) throw new ApiError(400, "Selected class does not exist.");
      await db.insert(sections).values({ classId: body.addSection.classId, name: body.addSection.name });
      messages.push(`Section "${body.addSection.name}" added to ${classRow.name}`);
    }

    if (body.addSession) {
      await db.insert(academicSessions).values({
        name: body.addSession.name,
        startDate: body.addSession.startDate ?? null,
        endDate: body.addSession.endDate ?? null,
        isActive: false,
      });
      messages.push(`Academic session "${body.addSession.name}" added`);
    }

    if (body.activateSessionId) {
      await db.update(academicSessions).set({ isActive: false });
      await db.update(academicSessions).set({ isActive: true }).where(eq(academicSessions.id, body.activateSessionId));
      messages.push("Active academic session updated");
    }

    if (body.deleteClassId) {
      const [used] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(students)
        .where(eq(students.classId, body.deleteClassId));
      if ((used?.count ?? 0) > 0) {
        throw new ApiError(409, "This class still has students assigned and cannot be deleted.");
      }
      await db.delete(classes).where(eq(classes.id, body.deleteClassId));
      messages.push("Class deleted");
    }

    if (body.deleteSectionId) {
      const [used] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(students)
        .where(eq(students.sectionId, body.deleteSectionId));
      if ((used?.count ?? 0) > 0) {
        throw new ApiError(409, "This section still has students assigned and cannot be deleted.");
      }
      await db.delete(sections).where(eq(sections.id, body.deleteSectionId));
      messages.push("Section deleted");
    }

    if (!messages.length) throw new ApiError(400, "Nothing to update.");
    await logActivity({
      user,
      action: "SETTINGS_UPDATED",
      entity: "settings",
      description: messages.join("; "),
    });

    return { ok: true, messages };
  });
}
