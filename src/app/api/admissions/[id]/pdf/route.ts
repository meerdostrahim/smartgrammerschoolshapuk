import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, admissionDocuments, admissions, classes } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handle, searchParamsOf } from "@/lib/http";
import { buildAdmissionPdf, pdfResponse } from "@/lib/pdf";
import { getSchoolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("admissions.view");
    const { id } = await ctx.params;
    const admissionId = Number(id);
    const rows = await db
      .select({ admission: admissions, classApplied: classes.name, sessionName: academicSessions.name })
      .from(admissions)
      .leftJoin(classes, eq(admissions.classAppliedId, classes.id))
      .leftJoin(academicSessions, eq(admissions.sessionId, academicSessions.id))
      .where(and(eq(admissions.id, admissionId), isNull(admissions.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, "Admission record not found.");
    const docs = await db.select().from(admissionDocuments).where(eq(admissionDocuments.admissionId, admissionId));

    const school = await getSchoolSettings();
    const bytes = await buildAdmissionPdf(
      {
        reference: row.admission.reference,
        status: row.admission.status,
        createdAt: row.admission.createdAt,
        sessionName: row.sessionName,
        studentName: row.admission.studentName,
        fatherName: row.admission.fatherName,
        dateOfBirth: row.admission.dateOfBirth,
        gender: row.admission.gender,
        bForm: row.admission.bForm,
        previousClass: row.admission.previousClass,
        classApplied: row.classApplied ?? "-",
        previousSchool: row.admission.previousSchool,
        guardianName: row.admission.guardianName,
        relationship: row.admission.relationship,
        contactNumber: row.admission.contactNumber,
        alternateContact: row.admission.alternateContact,
        address: row.admission.address,
        remarks: row.admission.remarks,
        documents: docs.map((d) => ({ docType: d.docType, fileName: d.fileName })),
      },
      school,
    );
    const inline = searchParamsOf(req).get("inline") === "1";
    return pdfResponse(bytes, `admission-${row.admission.reference}.pdf`, inline);
  });
}
