import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, challans, classes, fees, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, searchParamsOf } from "@/lib/http";
import { buildChallanPdf, pdfResponse } from "@/lib/pdf";
import { getSchoolSettings } from "@/lib/settings";
import { feeStatus } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("fees.view");
    const { id } = await ctx.params;
    const inline = searchParamsOf(req).get("inline") === "1";

    if (isNoDbMode()) {
      const store = getMockStore();
      const challan = store.challans.find((c) => c.id === Number(id));
      if (!challan) throw new ApiError(404, "Challan not found.");
      const fee = store.fees.find((f) => f.id === challan.feeId);
      const student = store.students.find((s) => s.id === challan.studentId);
      if (!fee || !student) throw new ApiError(404, "Challan fee or student record not found.");
      const school = await getSchoolSettings();
      const status = challan.status === "Paid" ? "Paid" : feeStatus(fee.totalAmount, fee.paidAmount, fee.dueDate);
      const bytes = await buildChallanPdf(
        {
          challanNo: challan.challanNo,
          serialNo: challan.serialNo,
          issueDate: challan.issueDate,
          dueDate: challan.dueDate,
          status,
          feeMonth: fee.feeMonth,
          sessionName: store.sessions.find((s) => s.id === fee.sessionId)?.name ?? null,
          tuitionFee: fee.tuitionFee,
          admissionFee: fee.admissionFee,
          examinationFee: fee.examinationFee,
          otherCharges: fee.otherCharges,
          otherChargesLabel: fee.otherChargesLabel,
          totalAmount: fee.totalAmount,
          paidAmount: fee.paidAmount,
          studentName: student.fullName,
          rollNo: student.rollNo,
          fatherName: student.fatherName,
          className: store.classes.find((c) => c.id === student.classId)?.name ?? "-",
          sectionName: store.sections.find((sec) => sec.id === student.sectionId)?.name ?? "-",
        },
        school,
      );
      return pdfResponse(bytes, `challan-${challan.challanNo}.pdf`, inline);
    }
    const rows = await db
      .select({
        challan: challans,
        fee: fees,
        student: students,
        className: classes.name,
        sectionName: sections.name,
        sessionName: academicSessions.name,
      })
      .from(challans)
      .innerJoin(fees, eq(challans.feeId, fees.id))
      .innerJoin(students, eq(challans.studentId, students.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(sections, eq(students.sectionId, sections.id))
      .leftJoin(academicSessions, eq(fees.sessionId, academicSessions.id))
      .where(and(eq(challans.id, Number(id)), isNull(challans.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, "Challan not found.");

    const school = await getSchoolSettings();
    const status = row.challan.status === "Paid" ? "Paid" : feeStatus(row.fee.totalAmount, row.fee.paidAmount, row.fee.dueDate);
    const bytes = await buildChallanPdf(
      {
        challanNo: row.challan.challanNo,
        serialNo: row.challan.serialNo,
        issueDate: row.challan.issueDate,
        dueDate: row.challan.dueDate,
        status,
        feeMonth: row.fee.feeMonth,
        sessionName: row.sessionName,
        tuitionFee: row.fee.tuitionFee,
        admissionFee: row.fee.admissionFee,
        examinationFee: row.fee.examinationFee,
        otherCharges: row.fee.otherCharges,
        otherChargesLabel: row.fee.otherChargesLabel,
        totalAmount: row.fee.totalAmount,
        paidAmount: row.fee.paidAmount,
        studentName: row.student.fullName,
        rollNo: row.student.rollNo,
        fatherName: row.student.fatherName,
        className: row.className ?? "-",
        sectionName: row.sectionName ?? "-",
      },
      school,
    );
    return pdfResponse(bytes, `challan-${row.challan.challanNo}.pdf`, inline);
  });
}
