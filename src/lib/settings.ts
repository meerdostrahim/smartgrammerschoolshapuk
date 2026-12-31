import { eq } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, gradingRules, settings } from "@/db/schema";
import { DEFAULT_GRADING, SCHOOL_DEFAULT, type GradingRule, type SchoolSettings } from "./utils";

export async function getSetting<T>(key: string): Promise<T | null> {
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
    return (rows[0]?.value as T) ?? null;
  } catch {
    return null;
  }
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value: value as never, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value: value as never, updatedAt: new Date() } });
}

export async function getSchoolSettings(): Promise<SchoolSettings> {
  const stored = await getSetting<Partial<SchoolSettings>>("school");
  return { ...SCHOOL_DEFAULT, ...(stored ?? {}) } as SchoolSettings;
}

export async function getGradingRules(): Promise<GradingRule[]> {
  try {
    const rows = await db.select().from(gradingRules).orderBy(gradingRules.sortOrder);
    if (rows.length) {
      return rows.map((r) => ({
        grade: r.grade,
        minPercentage: Number(r.minPercentage),
        maxPercentage: Number(r.maxPercentage),
        remarks: r.remarks,
      }));
    }
  } catch {
    /* fall through */
  }
  const stored = await getSetting<GradingRule[]>("grading");
  if (stored && stored.length) return stored;
  return DEFAULT_GRADING;
}

export async function getActiveSession() {
  try {
    const rows = await db.select().from(academicSessions).orderBy(academicSessions.id);
    return rows.find((r) => r.isActive) ?? rows[rows.length - 1] ?? null;
  } catch {
    return null;
  }
}
