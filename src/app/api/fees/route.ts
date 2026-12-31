import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { challans, classes, fees, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, paging, readJson, searchParamsOf } from "@/lib/http";
import { feeStatus } from "@/lib/utils";
import { feeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("fees.view");
    const params = searchParamsOf(req);
    const { page, pageSize, offset } = paging(params, 10);
    const q = params.get("q")?.trim();
    const feeMonth = params.get("feeMonth");
    const paymentStatus = params.get("paymentStatus");
    const classId = Number(params.get("classId") ?? 0);

    if (isNoDbMode()) {
      const store = getMockStore();
      let rows = store.fees.map((f) => {
        const st = store.students.find((s) => s.id === f.studentId);
        const ch = store.challans.find((c) => c.feeId === f.id);
        return {
          ...f,
          studentName: st?.fullName ?? "Student",
          rollNo: st?.rollNo ?? "-",
          classId: st?.classId ?? 0,
          className: store.classes.find((c) => c.id === st?.classId)?.name ?? null,
          sectionName: store.sections.find((sec) => sec.id === st?.sectionId)?.name ?? null,
          challanId: ch?.id ?? null,
          challanNo: ch?.challanNo ?? null,
          challanStatus: ch?.status ?? null,
          effectiveStatus: feeStatus(f.totalAmount, f.paidAmount, f.dueDate),
        };
      });
      if (q) {
        const ql = q.toLowerCase();
        rows = rows.filter((r) => r.studentName.toLowerCase().includes(ql) || r.rollNo.toLowerCase().includes(ql));
      }
      if (feeMonth && feeMonth !== "all") rows = rows.filter((r) => r.feeMonth === feeMonth);
      if (paymentStatus && paymentStatus !== "all") rows = rows.filter((r) => r.paymentStatus === paymentStatus);
      if (classId > 0) rows = rows.filter((r) => r.classId === classId);
      const total = rows.length;
      const months = [...new Set(store.fees.map((f) => f.feeMonth))];
      return {
        items: rows.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
        months,
      };
    }

    const filters = [isNull(fees.deletedAt), isNull(students.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      filters.push(or(ilike(students.fullName, like), ilike(students.rollNo, like))!);
    }
    if (feeMonth && feeMonth !== "all") filters.push(eq(fees.feeMonth, feeMonth));
    if (paymentStatus && paymentStatus !== "all") filters.push(eq(fees.paymentStatus, paymentStatus));
    if (classId > 0) filters.push(eq(students.classId, classId));
    const where = and(...filters);

    const baseQuery = db
      .select({
        fee: fees,
        studentName: students.fullName,
        rollNo: students.rollNo,
        className: classes.name,
        sectionName: sections.name,
        challanId: challans.id,
        challanNo: challans.challanNo,
        challanStatus: challans.status,
      })
      .from(fees)
      .innerJoin(students, eq(fees.studentId, students.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(sections, eq(students.sectionId, sections.id))
      .leftJoin(challans, and(eq(challans.feeId, fees.id), isNull(challans.deletedAt)));

    const [rows, totalRow, monthRows] = await Promise.all([
      baseQuery.where(where).orderBy(desc(fees.id)).limit(pageSize).offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(fees)
        .innerJoin(students, eq(fees.studentId, students.id))
        .where(where),
      db.selectDistinct({ feeMonth: fees.feeMonth }).from(fees).where(isNull(fees.deletedAt)).orderBy(desc(fees.feeMonth)),
    ]);

    const total = totalRow[0]?.count ?? 0;
    return {
      items: rows.map((r) => ({
        ...r.fee,
        studentName: r.studentName,
        rollNo: r.rollNo,
        className: r.className,
        sectionName: r.sectionName,
        challanId: r.challanId,
        challanNo: r.challanNo,
        challanStatus: r.challanStatus,
        effectiveStatus: feeStatus(r.fee.totalAmount, r.fee.paidAmount, r.fee.dueDate),
      })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      months: monthRows.map((m) => m.feeMonth),
    };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("fees.add");
    const body = await readJson(req, feeSchema);

    if (isNoDbMode()) {
      const store = getMockStore();
      const student = store.students.find((s) => s.id === body.studentId);
      if (!student) throw new ApiError(400, "Selected student does not exist.");
      const totalAmount = body.tuitionFee + body.admissionFee + body.examinationFee + body.otherCharges;
      if (totalAmount <= 0) throw new ApiError(400, "The total fee amount must be greater than zero.");
      const paidAmount = Math.min(body.paidAmount, totalAmount);
      const dueDate = body.dueDate ?? new Date().toISOString().slice(0, 10);
      const created = {
        id: ++store.counters.nextId,
        studentId: body.studentId,
        sessionId: body.sessionId ?? null,
        feeMonth: body.feeMonth,
        tuitionFee: body.tuitionFee,
        admissionFee: body.admissionFee,
        examinationFee: body.examinationFee,
        otherCharges: body.otherCharges,
        otherChargesLabel: body.otherChargesLabel ?? null,
        totalAmount,
        paidAmount,
        dueDate,
        paymentStatus: feeStatus(totalAmount, paidAmount, dueDate),
        paidDate: paidAmount >= totalAmount ? new Date().toISOString().slice(0, 10) : null,
        remarks: body.remarks ?? null,
        createdAt: new Date().toISOString(),
      };
      store.fees.push(created);
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "FEE_CREATED",
        description: `Added ${body.feeMonth} fee for ${student.fullName} (${student.rollNo}) totalling Rs ${totalAmount} (Paid: Rs ${paidAmount}).`,
        createdAt: new Date().toISOString(),
      });
      return { fee: created };
    }

    const student = (await db
      .select()
      .from(students)
      .where(and(eq(students.id, body.studentId), isNull(students.deletedAt)))
      .limit(1))[0];
    if (!student) throw new ApiError(400, "Selected student does not exist.");

    const totalAmount = body.tuitionFee + body.admissionFee + body.examinationFee + body.otherCharges;
    if (totalAmount <= 0) throw new ApiError(400, "The total fee amount must be greater than zero.");
    const paidAmount = Math.min(body.paidAmount, totalAmount);
    const dueDate = body.dueDate ?? new Date().toISOString().slice(0, 10);

    const [created] = await db
      .insert(fees)
      .values({
        studentId: body.studentId,
        sessionId: body.sessionId ?? null,
        feeMonth: body.feeMonth,
        tuitionFee: body.tuitionFee,
        admissionFee: body.admissionFee,
        examinationFee: body.examinationFee,
        otherCharges: body.otherCharges,
        otherChargesLabel: body.otherChargesLabel,
        totalAmount,
        paidAmount,
        dueDate,
        paymentStatus: feeStatus(totalAmount, paidAmount, dueDate),
        paidDate: paidAmount >= totalAmount ? new Date().toISOString().slice(0, 10) : null,
        remarks: body.remarks,
        createdBy: user.id,
      })
      .returning();

    await logActivity({
      user,
      action: "FEE_CREATED",
      entity: "fees",
      entityId: created!.id,
      description: `Added ${body.feeMonth} fee for ${student.fullName} (${student.rollNo}) totalling Rs ${totalAmount}.`,
    });

    return { fee: created };
  });
}
