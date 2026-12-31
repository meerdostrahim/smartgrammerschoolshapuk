import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  academicSessions,
  classes,
  gradingRules,
  permissions,
  roles,
  sections,
  subjects,
  timetableSettings,
} from "@/db/schema";
import { getSchoolSettings } from "@/lib/settings";
import { isNoDbMode, requireUser } from "@/lib/auth";
import { getMockMeta, getMockStore } from "@/lib/mock-data";
import { handle } from "@/lib/http";
import { ROLE_CEILING, isRoleCode, type RoleCode } from "@/lib/permissions";
import { DEFAULT_GRADING } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Shared lookup data for every module (classes, sections, sessions, grading, permissions). */
export async function GET() {
  return handle(async () => {
    await requireUser();
    if (isNoDbMode()) return getMockMeta();

    const [classRows, sectionRows, sessionRows, gradeRows, permRows, roleRows, subjectRows, settingRows] =
      await Promise.all([
        db.select().from(classes).orderBy(asc(classes.displayOrder)),
        db.select().from(sections).orderBy(asc(sections.name)),
        db.select().from(academicSessions).orderBy(asc(academicSessions.id)),
        db.select().from(gradingRules).orderBy(asc(gradingRules.sortOrder)),
        db.select().from(permissions).orderBy(asc(permissions.sortOrder)),
        db.select().from(roles).orderBy(asc(roles.id)),
        db.select().from(subjects).orderBy(asc(subjects.name)),
        db.select().from(timetableSettings).limit(1),
      ]);

    const school = await getSchoolSettings();
    const activeSession = sessionRows.find((s) => s.isActive) ?? sessionRows[sessionRows.length - 1] ?? null;

    return {
      school,
      classes: classRows,
      sections: sectionRows,
      sessions: sessionRows,
      activeSessionId: activeSession?.id ?? null,
      grading: gradeRows.length
        ? gradeRows.map((g) => ({
            grade: g.grade,
            minPercentage: Number(g.minPercentage),
            maxPercentage: Number(g.maxPercentage),
            remarks: g.remarks,
          }))
        : DEFAULT_GRADING,
      permissions: permRows.map((p) => ({ code: p.code, module: p.module, label: p.label })),
      roles: roleRows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        ceiling: isRoleCode(r.code) ? ROLE_CEILING[r.code as RoleCode] : [],
      })),
      subjects: subjectRows,
      timetableSetting: settingRows[0] ?? null,
    };
  });
}

export async function POST() {
  return handle(async () => {
    await requireUser();
    if (isNoDbMode()) return { subjects: getMockStore().subjects.filter((s) => s.isActive) };
    const rows = await db.select().from(subjects).where(eq(subjects.isActive, true));
    return { subjects: rows };
  });
}
