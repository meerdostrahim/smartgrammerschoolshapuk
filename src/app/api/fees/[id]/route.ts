import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { challans, fees, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { feeStatus } from "@/lib/utils";
import { feeUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("fees.view");
    const { id } = await ctx.params;
    if (isNoDbMode()) {
      const store = getMockStore();
      const fee = store.fees.find((f) => f.id === Number(id));
      if (!fee) throw new ApiError(404, "Fee record not found.");
      const student = store.students.find((s) => s.id === fee.studentId);
      return {
        fee: {
          ...fee,
          studentName: student?.fullName ?? "Student",
          rollNo: student?.rollNo ?? "-",
          effectiveStatus: feeStatus(fee.totalAmount, fee.paidAmount, fee.dueDate),
        },
      };
    }
    const rows = await db
      .select({ fee: fees, studentName: students.fullName, rollNo: students.rollNo })
      .from(fees)
      .innerJoin(students, eq(fees.studentId, students.id))
      .where(and(eq(fees.id, Number(id)), isNull(fees.deletedAt)))
      .limit(1);
    if (!rows[0]) throw new ApiError(404, "Fee record not found.");
    return {
      fee: {
        ...rows[0].fee,
        studentName: rows[0].studentName,
        rollNo: rows[0].rollNo,
        effectiveStatus: feeStatus(rows[0].fee.totalAmount, rows[0].fee.paidAmount, rows[0].fee.dueDate),
      },
    };
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("fees.edit");
    const { id } = await ctx.params;
    const feeId = Number(id);
    if (isNoDbMode()) {
      const store = getMockStore();
      const existing = store.fees.find((f) => f.id === feeId);
      if (!existing) throw new ApiError(404, "Fee record not found.");
      const body = await readJson(req, feeUpdateSchema);
      const tuitionFee = body.tuitionFee ?? existing.tuitionFee;
      const admissionFee = body.admissionFee ?? existing.admissionFee;
      const examinationFee = body.examinationFee ?? existing.examinationFee;
      const otherCharges = body.otherCharges ?? existing.otherCharges;
      const totalAmount = tuitionFee + admissionFee + examinationFee + otherCharges;
      const paidAmount = Math.min(body.paidAmount ?? existing.paidAmount, totalAmount);
      const dueDate = body.dueDate ?? existing.dueDate;
      const status = feeStatus(totalAmount, paidAmount, dueDate);
      const paidDate =
        body.paidDate ??
        (paidAmount >= totalAmount && totalAmount > 0
          ? (existing.paidDate ?? new Date().toISOString().slice(0, 10))
          : null);
      Object.assign(existing, {
        tuitionFee,
        admissionFee,
        examinationFee,
        otherCharges,
        otherChargesLabel: body.otherChargesLabel === undefined ? existing.otherChargesLabel : body.otherChargesLabel,
        totalAmount,
        paidAmount,
        dueDate,
        paymentStatus: status,
        paidDate: status === "Paid" ? paidDate : null,
        remarks: body.remarks === undefined ? existing.remarks : body.remarks,
      });
      const linked = store.challans.find((c) => c.feeId === feeId);
      if (linked) {
        linked.totalAmount = totalAmount;
        linked.status = status === "Paid" ? "Paid" : "Issued";
      }
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "FEE_UPDATED",
        description: `Updated ${existing.feeMonth} fee record: total Rs ${totalAmount}, paid Rs ${paidAmount} (${status}).`,
        createdAt: new Date().toISOString(),
      });
      return { fee: existing };
    }
    const existing = (await db.select().from(fees).where(and(eq(fees.id, feeId), isNull(fees.deletedAt))).limit(1))[0];
    if (!existing) throw new ApiError(404, "Fee record not found.");

    const body = await readJson(req, feeUpdateSchema);
    const tuitionFee = body.tuitionFee ?? existing.tuitionFee;
    const admissionFee = body.admissionFee ?? existing.admissionFee;
    const examinationFee = body.examinationFee ?? existing.examinationFee;
    const otherCharges = body.otherCharges ?? existing.otherCharges;
    const totalAmount = tuitionFee + admissionFee + examinationFee + otherCharges;
    const paidAmount = Math.min(body.paidAmount ?? existing.paidAmount, totalAmount);
    const dueDate = body.dueDate ?? existing.dueDate;
    const status = feeStatus(totalAmount, paidAmount, dueDate);
    const paidDate =
      body.paidDate ??
      (paidAmount >= totalAmount && totalAmount > 0
        ? (existing.paidDate ?? new Date().toISOString().slice(0, 10))
        : null);

    const [updated] = await db
      .update(fees)
      .set({
        tuitionFee,
        admissionFee,
        examinationFee,
        otherCharges,
        otherChargesLabel: body.otherChargesLabel === undefined ? existing.otherChargesLabel : body.otherChargesLabel,
        totalAmount,
        paidAmount,
        dueDate,
        paymentStatus: status,
        paidDate: status === "Paid" ? paidDate : null,
        remarks: body.remarks === undefined ? existing.remarks : body.remarks,
        updatedAt: new Date(),
      })
      .where(eq(fees.id, feeId))
      .returning();

    // keep linked challan in sync
    await db
      .update(challans)
      .set({ totalAmount, status: status === "Paid" ? "Paid" : "Issued" })
      .where(and(eq(challans.feeId, feeId), isNull(challans.deletedAt)));

    await logActivity({
      user,
      action: "FEE_UPDATED",
      entity: "fees",
      entityId: feeId,
      description: `Updated ${existing.feeMonth} fee record: total Rs ${totalAmount}, paid Rs ${paidAmount} (${status}).`,
    });

    return { fee: updated };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("fees.delete");
    const { id } = await ctx.params;
    const feeId = Number(id);
    if (isNoDbMode()) {
      const store = getMockStore();
      const idx = store.fees.findIndex((f) => f.id === feeId);
      if (idx === -1) throw new ApiError(404, "Fee record not found.");
      const [removed] = store.fees.splice(idx, 1);
      store.challans = store.challans.filter((c) => c.feeId !== feeId);
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "FEE_DELETED",
        description: `Deleted ${removed!.feeMonth} fee record and cancelled its challan.`,
        createdAt: new Date().toISOString(),
      });
      return { ok: true };
    }
    const existing = (await db.select().from(fees).where(and(eq(fees.id, feeId), isNull(fees.deletedAt))).limit(1))[0];
    if (!existing) throw new ApiError(404, "Fee record not found.");

    await db.update(fees).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(fees.id, feeId));
    // cancelled challans keep their numbers forever
    await db
      .update(challans)
      .set({ status: "Cancelled", cancelledAt: new Date(), deletedAt: new Date() })
      .where(and(eq(challans.feeId, feeId), isNull(challans.deletedAt)));

    await logActivity({
      user,
      action: "FEE_DELETED",
      entity: "fees",
      entityId: feeId,
      description: `Deleted ${existing.feeMonth} fee record and cancelled its challan (numbers are never reused).`,
    });
    return { ok: true };
  });
}
