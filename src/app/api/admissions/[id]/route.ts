import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, admissionDocuments, admissions, classes, sections, students } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, logActivity, nextNumber, readJson } from "@/lib/http";
import { admissionUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function loadAdmission(id: number) {
  const rows = await db
    .select({
      admission: admissions,
      classApplied: classes.name,
      sessionName: academicSessions.name,
    })
    .from(admissions)
    .leftJoin(classes, eq(admissions.classAppliedId, classes.id))
    .leftJoin(academicSessions, eq(admissions.sessionId, academicSessions.id))
    .where(and(eq(admissions.id, id), isNull(admissions.deletedAt)))
    .limit(1);
  if (!rows[0]) return null;
  const documents = await db.select().from(admissionDocuments).where(eq(admissionDocuments.admissionId, id));
  return { ...rows[0].admission, classApplied: rows[0].classApplied, sessionName: rows[0].sessionName, documents };
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("admissions.view");
    const { id } = await ctx.params;
    const admission = await loadAdmission(Number(id));
    if (!admission) throw new ApiError(404, "Admission record not found.");
    return { admission };
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("admissions.edit");
    const { id } = await ctx.params;
    const admissionId = Number(id);
    const existing = (await db
      .select()
      .from(admissions)
      .where(and(eq(admissions.id, admissionId), isNull(admissions.deletedAt)))
      .limit(1))[0];
    if (!existing) throw new ApiError(404, "Admission record not found.");

    const body = await readJson(req, admissionUpdateSchema);
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    const fields = [
      "studentName",
      "fatherName",
      "dateOfBirth",
      "gender",
      "bForm",
      "previousClass",
      "classAppliedId",
      "previousSchool",
      "guardianName",
      "relationship",
      "contactNumber",
      "alternateContact",
      "address",
      "photoUrl",
      "sessionId",
      "status",
      "remarks",
    ] as const;
    for (const field of fields) {
      if (body[field] !== undefined) updates[field] = body[field];
    }
    if (body.dateOfBirth) updates.dateOfBirth = body.dateOfBirth;
    if (body.classAppliedId) {
      const classRow = (await db.select().from(classes).where(eq(classes.id, body.classAppliedId)).limit(1))[0];
      if (!classRow) throw new ApiError(400, "Selected class does not exist.");
    }

    await db.update(admissions).set(updates).where(eq(admissions.id, admissionId));

    if (body.documents) {
      await db.delete(admissionDocuments).where(eq(admissionDocuments.admissionId, admissionId));
      if (body.documents.length) {
        await db.insert(admissionDocuments).values(
          body.documents.map((d) => ({
            admissionId,
            docType: d.docType,
            fileName: d.fileName,
            fileUrl: d.fileUrl,
          })),
        );
      }
    }

    let linkedStudent: { id: number; rollNo: string } | null = null;
    const status = (body.status ?? existing.status) as string;
    if (body.linkStudent && !existing.studentId && status === "Approved") {
      if (!user.permissions.includes("students.add")) {
        throw new ApiError(403, "The Add Student privilege is required to link an approved admission to a student record.");
      }
      const classId = (body.classAppliedId ?? existing.classAppliedId)!;
      const sectionRow = (await db.select().from(sections).where(eq(sections.classId, classId)).limit(1))[0];
      const rollNo = await nextNumber("student", "SGSPK-");
      const [student] = await db
        .insert(students)
        .values({
          rollNo,
          fullName: body.studentName ?? existing.studentName,
          fatherName: body.fatherName ?? existing.fatherName,
          cnic: body.bForm ?? existing.bForm,
          dateOfBirth: body.dateOfBirth ?? existing.dateOfBirth,
          gender: body.gender ?? existing.gender,
          classId,
          sectionId: sectionRow?.id ?? null,
          address: body.address ?? existing.address,
          contactNumber: body.contactNumber ?? existing.contactNumber,
          guardianContact: body.contactNumber ?? existing.contactNumber,
          photoUrl: body.photoUrl ?? existing.photoUrl,
          admissionDate: new Date().toISOString().slice(0, 10),
          status: "Active",
          createdBy: user.id,
        })
        .returning({ id: students.id, rollNo: students.rollNo });
      await db.update(admissions).set({ studentId: student!.id }).where(eq(admissions.id, admissionId));
      linkedStudent = student!;
      await logActivity({
        user,
        action: "STUDENT_CREATED",
        entity: "students",
        entityId: student!.id,
        description: `Linked admission ${existing.reference} to student ${student!.rollNo}.`,
      });
    }

    await logActivity({
      user,
      action: "ADMISSION_UPDATED",
      entity: "admissions",
      entityId: admissionId,
      description: `Updated admission ${existing.reference} (status: ${status}).`,
    });

    return { admission: await loadAdmission(admissionId), linkedStudent };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("admissions.delete");
    const { id } = await ctx.params;
    const admissionId = Number(id);
    const existing = (await db
      .select()
      .from(admissions)
      .where(and(eq(admissions.id, admissionId), isNull(admissions.deletedAt)))
      .limit(1))[0];
    if (!existing) throw new ApiError(404, "Admission record not found.");

    await db
      .update(admissions)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(admissions.id, admissionId));

    await logActivity({
      user,
      action: "ADMISSION_DELETED",
      entity: "admissions",
      entityId: admissionId,
      description: `Deleted admission ${existing.reference}.`,
    });
    return { ok: true };
  });
}
