import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { admissions, challans, classes, fees, results, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { studentUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("students.view");
    const { id } = await ctx.params;
    const studentId = Number(id);
    if (!Number.isFinite(studentId)) throw new ApiError(400, "Invalid student reference.");

    if (isNoDbMode()) {
      const store = getMockStore();
      const s = store.students.find((x) => x.id === studentId);
      if (!s) throw new ApiError(404, "Student not found.");
      return {
        student: {
          ...s,
          className: store.classes.find((c) => c.id === s.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === s.sectionId)?.name ?? null,
        },
        fees: store.fees.filter((f) => f.studentId === studentId),
        challans: store.challans.filter((c) => c.studentId === studentId),
        results: store.results.filter((r) => r.studentId === studentId),
        admission: store.admissions.find((a) => a.studentId === studentId) ?? null,
      };
    }

    const rows = await db
      .select({
        student: students,
        className: classes.name,
        sectionName: sections.name,
      })
      .from(students)
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(sections, eq(students.sectionId, sections.id))
      .where(and(eq(students.id, studentId), isNull(students.deletedAt)))
      .limit(1);
    if (!rows[0]) throw new ApiError(404, "Student not found.");

    const [feeRows, challanRows, resultRows, admissionRows] = await Promise.all([
      db.select().from(fees).where(and(eq(fees.studentId, studentId), isNull(fees.deletedAt))).orderBy(desc(fees.id)).limit(12),
      db
        .select()
        .from(challans)
        .where(and(eq(challans.studentId, studentId), isNull(challans.deletedAt)))
        .orderBy(desc(challans.id))
        .limit(12),
      db
        .select()
        .from(results)
        .where(and(eq(results.studentId, studentId), isNull(results.deletedAt)))
        .orderBy(desc(results.id))
        .limit(12),
      db.select().from(admissions).where(eq(admissions.studentId, studentId)).limit(1),
    ]);

    return {
      student: { ...rows[0].student, className: rows[0].className, sectionName: rows[0].sectionName },
      fees: feeRows,
      challans: challanRows,
      results: resultRows,
      admission: admissionRows[0] ?? null,
    };
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("students.edit");
    const { id } = await ctx.params;
    const studentId = Number(id);
    const body = await readJson(req, studentUpdateSchema);

    const existing = (await db.select().from(students).where(and(eq(students.id, studentId), isNull(students.deletedAt))).limit(1))[0];
    if (!existing) throw new ApiError(404, "Student not found.");

    const classId = body.classId ?? existing.classId;
    const sectionId = body.sectionId === undefined ? existing.sectionId : body.sectionId;
    if (body.classId) {
      const classRow = (await db.select().from(classes).where(eq(classes.id, body.classId)).limit(1))[0];
      if (!classRow) throw new ApiError(400, "Selected class does not exist.");
    }
    if (sectionId) {
      const sectionRow = (await db.select().from(sections).where(eq(sections.id, sectionId)).limit(1))[0];
      if (!sectionRow || sectionRow.classId !== classId) {
        throw new ApiError(400, "Selected section does not belong to the chosen class.");
      }
    }

    const updates = {
      fullName: body.fullName ?? existing.fullName,
      fatherName: body.fatherName ?? existing.fatherName,
      cnic: body.cnic === undefined ? existing.cnic : body.cnic,
      dateOfBirth: body.dateOfBirth === undefined ? existing.dateOfBirth : body.dateOfBirth,
      gender: body.gender ?? existing.gender,
      classId,
      sectionId,
      address: body.address === undefined ? existing.address : body.address,
      contactNumber: body.contactNumber === undefined ? existing.contactNumber : body.contactNumber,
      guardianContact: body.guardianContact === undefined ? existing.guardianContact : body.guardianContact,
      photoUrl: body.photoUrl === undefined ? existing.photoUrl : body.photoUrl,
      admissionDate: body.admissionDate === undefined ? existing.admissionDate : body.admissionDate,
      status: body.status ?? existing.status,
      updatedAt: new Date(),
    };

    const [updated] = await db.update(students).set(updates).where(eq(students.id, studentId)).returning();

    await logActivity({
      user,
      action: "STUDENT_UPDATED",
      entity: "students",
      entityId: studentId,
      description: `Updated student record ${existing.rollNo} - ${updates.fullName}.`,
    });

    return { student: updated };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("students.delete");
    const { id } = await ctx.params;
    const studentId = Number(id);

    const existing = (await db.select().from(students).where(and(eq(students.id, studentId), isNull(students.deletedAt))).limit(1))[0];
    if (!existing) throw new ApiError(404, "Student not found.");

    // Soft delete keeps financial and academic history intact.
    await db
      .update(students)
      .set({ deletedAt: new Date(), status: "Inactive", updatedAt: new Date() })
      .where(eq(students.id, studentId));

    await logActivity({
      user,
      action: "STUDENT_DELETED",
      entity: "students",
      entityId: studentId,
      description: `Archived student record ${existing.rollNo} - ${existing.fullName}. Roll numbers are never reused.`,
    });

    return { ok: true };
  });
}
