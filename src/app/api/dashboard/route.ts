import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  admissions,
  challans,
  classTimetables,
  classes,
  fees,
  results,
  sections,
  students,
  users,
} from "@/db/schema";
import { isNoDbMode, requireUser } from "@/lib/auth";
import { buildMockDashboard } from "@/lib/mock-data";
import { handle } from "@/lib/http";
import { monthLabelToIndex } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();

    if (isNoDbMode()) {
      const payload = buildMockDashboard(user.roleCode);
      if (user.roleCode !== "super_admin") {
        payload.recent.activity = [];
      }
      return payload;
    }

    const [
      studentCount,
      admissionCount,
      classCount,
      challanCount,
      resultCount,
      userCount,
      feeTotals,
      statusCounts,
      monthlyFees,
      studentsByClass,
      admissionsByMonth,
      examPerformance,
      recentStudents,
      recentAdmissions,
      recentFees,
      recentChallans,
      recentResults,
      recentActivity,
      todayStats,
      timetableCount,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(students).where(isNull(students.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(admissions).where(isNull(admissions.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(classes),
      db.select({ count: sql<number>`count(*)::int` }).from(challans).where(isNull(challans.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(results).where(isNull(results.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(users).where(and(eq(users.status, "active"), isNull(users.deletedAt))),
      db
        .select({
          collected: sql<number>`coalesce(sum(${fees.paidAmount}), 0)::int`,
          billed: sql<number>`coalesce(sum(${fees.totalAmount}), 0)::int`,
          outstanding: sql<number>`coalesce(sum(${fees.totalAmount} - ${fees.paidAmount}), 0)::int`,
        })
        .from(fees)
        .where(isNull(fees.deletedAt)),
      db
        .select({ status: fees.paymentStatus, count: sql<number>`count(*)::int`, amount: sql<number>`coalesce(sum(${fees.totalAmount} - ${fees.paidAmount}), 0)::int` })
        .from(fees)
        .where(isNull(fees.deletedAt))
        .groupBy(fees.paymentStatus),
      db
        .select({
          feeMonth: fees.feeMonth,
          collected: sql<number>`coalesce(sum(${fees.paidAmount}), 0)::int`,
          pending: sql<number>`coalesce(sum(${fees.totalAmount} - ${fees.paidAmount}), 0)::int`,
        })
        .from(fees)
        .where(isNull(fees.deletedAt))
        .groupBy(fees.feeMonth),
      db
        .select({ className: classes.name, count: sql<number>`count(*)::int` })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id))
        .where(isNull(students.deletedAt))
        .groupBy(classes.name, classes.displayOrder)
        .orderBy(asc(classes.displayOrder)),
      db
        .select({ month: sql<string>`to_char(${admissions.createdAt}, 'YYYY-MM')`, count: sql<number>`count(*)::int` })
        .from(admissions)
        .where(isNull(admissions.deletedAt))
        .groupBy(sql`to_char(${admissions.createdAt}, 'YYYY-MM')`)
        .orderBy(sql`to_char(${admissions.createdAt}, 'YYYY-MM')`),
      db
        .select({
          examName: results.examName,
          average: sql<number>`round(avg(${results.percentage})::numeric, 1)::float8`,
          count: sql<number>`count(*)::int`,
          passed: sql<number>`coalesce(sum(case when ${results.status} = 'Pass' then 1 else 0 end), 0)::int`,
        })
        .from(results)
        .where(isNull(results.deletedAt))
        .groupBy(results.examName),
      db
        .select({
          id: students.id,
          rollNo: students.rollNo,
          fullName: students.fullName,
          className: classes.name,
          createdAt: students.createdAt,
        })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id))
        .where(isNull(students.deletedAt))
        .orderBy(desc(students.id))
        .limit(5),
      db
        .select({
          id: admissions.id,
          reference: admissions.reference,
          studentName: admissions.studentName,
          status: admissions.status,
          createdAt: admissions.createdAt,
          className: classes.name,
        })
        .from(admissions)
        .leftJoin(classes, eq(admissions.classAppliedId, classes.id))
        .where(isNull(admissions.deletedAt))
        .orderBy(desc(admissions.id))
        .limit(5),
      db
        .select({
          id: fees.id,
          feeMonth: fees.feeMonth,
          totalAmount: fees.totalAmount,
          paidAmount: fees.paidAmount,
          paymentStatus: fees.paymentStatus,
          createdAt: fees.createdAt,
          studentName: students.fullName,
          rollNo: students.rollNo,
        })
        .from(fees)
        .innerJoin(students, eq(fees.studentId, students.id))
        .where(isNull(fees.deletedAt))
        .orderBy(desc(fees.id))
        .limit(5),
      db
        .select({
          id: challans.id,
          challanNo: challans.challanNo,
          totalAmount: challans.totalAmount,
          status: challans.status,
          issueDate: challans.issueDate,
          studentName: students.fullName,
          rollNo: students.rollNo,
        })
        .from(challans)
        .innerJoin(students, eq(challans.studentId, students.id))
        .where(isNull(challans.deletedAt))
        .orderBy(desc(challans.id))
        .limit(5),
      db
        .select({
          id: results.id,
          examName: results.examName,
          percentage: results.percentage,
          grade: results.grade,
          status: results.status,
          createdAt: results.createdAt,
          studentName: students.fullName,
          rollNo: students.rollNo,
        })
        .from(results)
        .innerJoin(students, eq(results.studentId, students.id))
        .where(isNull(results.deletedAt))
        .orderBy(desc(results.id))
        .limit(5),
      db
        .select({
          id: activityLogs.id,
          userName: activityLogs.userName,
          role: activityLogs.role,
          action: activityLogs.action,
          description: activityLogs.description,
          createdAt: activityLogs.createdAt,
        })
        .from(activityLogs)
        .orderBy(desc(activityLogs.id))
        .limit(8),
      Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(admissions)
          .where(sql`${admissions.createdAt}::date = current_date`),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(fees)
          .where(sql`${fees.createdAt}::date = current_date`),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(results)
          .where(sql`${results.createdAt}::date = current_date`),
      ]),
      db.select({ count: sql<number>`count(*)::int` }).from(classTimetables).where(isNull(classTimetables.deletedAt)),
    ]);

    const monthlyCollection = monthlyFees
      .map((m) => ({ ...m, order: monthLabelToIndex(m.feeMonth) }))
      .filter((m) => m.order >= 0)
      .sort((a, b) => a.order - b.order)
      .slice(-6)
      .map(({ feeMonth, collected, pending }) => ({ month: feeMonth, collected, pending }));

    const totals = feeTotals[0] ?? { collected: 0, billed: 0, outstanding: 0 };

    return {
      role: user.roleCode,
      cards: {
        totalStudents: studentCount[0]?.count ?? 0,
        totalAdmissions: admissionCount[0]?.count ?? 0,
        totalClasses: classCount[0]?.count ?? 0,
        feeCollected: totals.collected,
        pendingFees: totals.outstanding,
        totalChallans: challanCount[0]?.count ?? 0,
        totalResults: resultCount[0]?.count ?? 0,
        activeUsers: userCount[0]?.count ?? 0,
        totalTimetables: timetableCount[0]?.count ?? 0,
      },
      charts: {
        monthlyCollection,
        statusBreakdown: statusCounts.map((s) => ({ status: s.status, count: s.count, amount: s.amount })),
        studentsByClass: studentsByClass.filter((c) => c.className).map((c) => ({ className: c.className!, count: c.count })),
        admissionsByMonth,
        examPerformance,
      },
      today: {
        admissions: todayStats[0]?.[0]?.count ?? 0,
        fees: todayStats[1]?.[0]?.count ?? 0,
        results: todayStats[2]?.[0]?.count ?? 0,
      },
      recent: {
        students: recentStudents,
        admissions: recentAdmissions,
        fees: recentFees,
        challans: recentChallans,
        results: recentResults,
        activity: user.roleCode === "super_admin" ? recentActivity : [],
      },
    };
  });
}
