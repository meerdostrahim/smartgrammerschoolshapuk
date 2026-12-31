import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { challans, classes, fees, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, nextNumber, paging, readJson, searchParamsOf } from "@/lib/http";
import { challanSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("fees.view");
    const params = searchParamsOf(req);
    const { page, pageSize, offset } = paging(params, 10);
    const q = params.get("q")?.trim();
    const status = params.get("status");
    const feeMonth = params.get("feeMonth");
    const classId = Number(params.get("classId") ?? 0);

    if (isNoDbMode()) {
      const store = getMockStore();
      let rows = store.challans.map((c) => {
        const f = store.fees.find((x) => x.id === c.feeId);
        const st = store.students.find((s) => s.id === c.studentId);
        return {
          ...c,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
          classId: st?.classId ?? 0,
          className: store.classes.find((cl) => cl.id === st?.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === st?.sectionId)?.name ?? null,
          feeMonth: f?.feeMonth ?? "-",
          paidAmount: f?.paidAmount ?? 0,
          paymentStatus: f?.paymentStatus ?? "Unpaid",
        };
      });
      if (q) {
        const ql = q.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.challanNo.toLowerCase().includes(ql) ||
            r.serialNo.toLowerCase().includes(ql) ||
            r.studentName.toLowerCase().includes(ql) ||
            r.rollNo.toLowerCase().includes(ql),
        );
      }
      if (status && status !== "all") rows = rows.filter((r) => r.status === status);
      if (feeMonth && feeMonth !== "all") rows = rows.filter((r) => r.feeMonth === feeMonth);
      if (classId > 0) rows = rows.filter((r) => r.classId === classId);
      const total = rows.length;
      return {
        items: rows.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
      };
    }

    const filters = [isNull(challans.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      filters.push(
        or(
          ilike(challans.challanNo, like),
          ilike(challans.serialNo, like),
          ilike(students.fullName, like),
          ilike(students.rollNo, like),
        )!,
      );
    }
    if (status && status !== "all") filters.push(eq(challans.status, status));
    if (feeMonth && feeMonth !== "all") filters.push(eq(fees.feeMonth, feeMonth));
    if (classId > 0) filters.push(eq(students.classId, classId));
    const where = and(...filters);

    const [rows, totalRow] = await Promise.all([
      db
        .select({
          challan: challans,
          studentName: students.fullName,
          rollNo: students.rollNo,
          className: classes.name,
          sectionName: sections.name,
          feeMonth: fees.feeMonth,
          paidAmount: fees.paidAmount,
          paymentStatus: fees.paymentStatus,
        })
        .from(challans)
        .innerJoin(fees, eq(challans.feeId, fees.id))
        .innerJoin(students, eq(challans.studentId, students.id))
        .leftJoin(classes, eq(students.classId, classes.id))
        .leftJoin(sections, eq(students.sectionId, sections.id))
        .where(where)
        .orderBy(desc(challans.id))
        .limit(pageSize)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(challans)
        .innerJoin(fees, eq(challans.feeId, fees.id))
        .innerJoin(students, eq(challans.studentId, students.id))
        .where(where),
    ]);

    const total = totalRow[0]?.count ?? 0;
    return {
      items: rows.map((r) => ({
        ...r.challan,
        studentName: r.studentName,
        rollNo: r.rollNo,
        className: r.className,
        sectionName: r.sectionName,
        feeMonth: r.feeMonth,
        paidAmount: r.paidAmount,
        paymentStatus: r.paymentStatus,
      })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    };
  });
}

/** Generates a unique, never-reused challan reference (SGSS-001, SGSS-002, ...). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("fees.generate_challan");
    const body = await readJson(req, challanSchema);

    if (isNoDbMode()) {
      const store = getMockStore();
      const fee = store.fees.find((f) => f.id === body.feeId);
      if (!fee) throw new ApiError(404, "Fee record not found.");
      const student = store.students.find((s) => s.id === fee.studentId);
      if (!student) throw new ApiError(404, "Student not found for this fee record.");
      const existing = store.challans.find((c) => c.feeId === body.feeId);
      if (existing) {
        throw new ApiError(409, `A challan (${existing.challanNo}) already exists for this fee record.`);
      }
      store.counters.challan += 1;
      const number = `SGSS-${String(store.counters.challan).padStart(3, "0")}`;
      const created = {
        id: ++store.counters.nextId,
        challanNo: number,
        serialNo: number,
        feeId: fee.id,
        studentId: fee.studentId,
        sessionId: fee.sessionId,
        issueDate: body.issueDate ?? new Date().toISOString().slice(0, 10),
        dueDate: body.dueDate ?? fee.dueDate,
        totalAmount: fee.totalAmount,
        status: fee.paymentStatus === "Paid" ? "Paid" : "Issued",
      };
      store.challans.push(created);
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "CHALLAN_GENERATED",
        description: `Generated challan ${number} for ${student.fullName} (${student.rollNo}) - ${fee.feeMonth}.`,
        createdAt: new Date().toISOString(),
      });
      return { challan: created };
    }

    const feeRows = await db
      .select({ fee: fees, student: students })
      .from(fees)
      .innerJoin(students, eq(fees.studentId, students.id))
      .where(and(eq(fees.id, body.feeId), isNull(fees.deletedAt), isNull(students.deletedAt)))
      .limit(1);
    const record = feeRows[0];
    if (!record) throw new ApiError(404, "Fee record not found.");

    const existing = await db
      .select({ id: challans.id, challanNo: challans.challanNo })
      .from(challans)
      .where(and(eq(challans.feeId, body.feeId), isNull(challans.deletedAt)))
      .limit(1);
    if (existing[0]) {
      throw new ApiError(409, `A challan (${existing[0].challanNo}) already exists for this fee record.`);
    }

    const number = await nextNumber("challan", "SGSS-");
    const [created] = await db
      .insert(challans)
      .values({
        challanNo: number,
        serialNo: number,
        feeId: record.fee.id,
        studentId: record.fee.studentId,
        sessionId: record.fee.sessionId,
        issueDate: body.issueDate ?? new Date().toISOString().slice(0, 10),
        dueDate: body.dueDate ?? record.fee.dueDate,
        totalAmount: record.fee.totalAmount,
        status: record.fee.paymentStatus === "Paid" ? "Paid" : "Issued",
        createdBy: user.id,
      })
      .returning();

    await logActivity({
      user,
      action: "CHALLAN_GENERATED",
      entity: "challans",
      entityId: created!.id,
      description: `Generated challan ${number} for ${record.student.fullName} (${record.student.rollNo}) - ${record.fee.feeMonth}.`,
    });

    return { challan: created };
  });
}
