import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { challans, classes, fees, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("fees.view");
    const { id } = await ctx.params;
    const challanId = Number(id);

    if (isNoDbMode()) {
      const store = getMockStore();
      const challan = store.challans.find((c) => c.id === challanId);
      if (!challan) throw new ApiError(404, "Challan not found.");
      const fee = store.fees.find((f) => f.id === challan.feeId);
      const student = store.students.find((s) => s.id === challan.studentId);
      return {
        challan: {
          ...challan,
          fee: fee ?? null,
          studentName: student?.fullName ?? "Student",
          rollNo: student?.rollNo ?? "-",
          fatherName: student?.fatherName ?? "-",
          className: store.classes.find((cl) => cl.id === student?.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === student?.sectionId)?.name ?? null,
        },
      };
    }
    const rows = await db
      .select({
        challan: challans,
        fee: fees,
        student: students,
        className: classes.name,
        sectionName: sections.name,
      })
      .from(challans)
      .innerJoin(fees, eq(challans.feeId, fees.id))
      .innerJoin(students, eq(challans.studentId, students.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(sections, eq(students.sectionId, sections.id))
      .where(and(eq(challans.id, Number(id)), isNull(challans.deletedAt)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, "Challan not found.");
    return {
      challan: {
        ...row.challan,
        fee: row.fee,
        studentName: row.student.fullName,
        rollNo: row.student.rollNo,
        fatherName: row.student.fatherName,
        className: row.className,
        sectionName: row.sectionName,
      },
    };
  });
}

/** Cancels (soft deletes) a challan. Super Admin only. Numbers are never released. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requirePermission("fees.delete");
    const { id } = await ctx.params;
    const challanId = Number(id);

    if (isNoDbMode()) {
      const store = getMockStore();
      const idx = store.challans.findIndex((c) => c.id === challanId);
      if (idx === -1) throw new ApiError(404, "Challan not found.");
      const [removed] = store.challans.splice(idx, 1);
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "CHALLAN_CANCELLED",
        description: `Cancelled challan ${removed!.challanNo}. The reference number remains permanently reserved.`,
        createdAt: new Date().toISOString(),
      });
      return { ok: true };
    }
    const existing = (await db
      .select()
      .from(challans)
      .where(and(eq(challans.id, challanId), isNull(challans.deletedAt)))
      .limit(1))[0];
    if (!existing) throw new ApiError(404, "Challan not found.");

    await db
      .update(challans)
      .set({ status: "Cancelled", cancelledAt: new Date(), deletedAt: new Date() })
      .where(eq(challans.id, challanId));

    await logActivity({
      user,
      action: "CHALLAN_CANCELLED",
      entity: "challans",
      entityId: challanId,
      description: `Cancelled challan ${existing.challanNo}. The reference number remains permanently reserved.`,
    });
    return { ok: true };
  });
}
