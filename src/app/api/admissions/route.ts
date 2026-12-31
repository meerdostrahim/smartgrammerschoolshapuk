import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { academicSessions, admissionDocuments, admissions, classes } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, nextNumber, paging, readJson, searchParamsOf } from "@/lib/http";
import { admissionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("admissions.view");
    const params = searchParamsOf(req);
    const { page, pageSize, offset } = paging(params, 10);
    const q = params.get("q")?.trim();
    const status = params.get("status");
    const classId = Number(params.get("classId") ?? 0);

    if (isNoDbMode()) {
      const store = getMockStore();
      let rows = store.admissions.map((a) => ({
        ...a,
        classApplied: store.classes.find((c) => c.id === a.classAppliedId)?.name ?? null,
        sessionName: store.sessions.find((s) => s.id === a.sessionId)?.name ?? null,
      }));
      if (q) {
        const ql = q.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.studentName.toLowerCase().includes(ql) ||
            r.reference.toLowerCase().includes(ql) ||
            r.fatherName.toLowerCase().includes(ql),
        );
      }
      if (status && status !== "all") rows = rows.filter((r) => r.status === status);
      if (classId > 0) rows = rows.filter((r) => r.classAppliedId === classId);
      const total = rows.length;
      return {
        items: rows.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
      };
    }

    const filters = [isNull(admissions.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      filters.push(or(ilike(admissions.studentName, like), ilike(admissions.reference, like), ilike(admissions.fatherName, like))!);
    }
    if (status && status !== "all") filters.push(eq(admissions.status, status));
    if (classId > 0) filters.push(eq(admissions.classAppliedId, classId));
    const where = and(...filters);

    const [items, totalRow] = await Promise.all([
      db
        .select({
          admission: admissions,
          classApplied: classes.name,
          sessionName: academicSessions.name,
        })
        .from(admissions)
        .leftJoin(classes, eq(admissions.classAppliedId, classes.id))
        .leftJoin(academicSessions, eq(admissions.sessionId, academicSessions.id))
        .where(where)
        .orderBy(desc(admissions.id))
        .limit(pageSize)
        .offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(admissions).where(where),
    ]);

    const total = totalRow[0]?.count ?? 0;
    return {
      items: items.map((row) => ({
        ...row.admission,
        classApplied: row.classApplied,
        sessionName: row.sessionName,
      })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    };
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("admissions.add");
    const body = await readJson(req, admissionSchema);

    const classRow = (await db.select().from(classes).where(eq(classes.id, body.classAppliedId)).limit(1))[0];
    if (!classRow) throw new ApiError(400, "Selected class does not exist.");

    const reference = await nextNumber("admission", "SGADM-");
    const [created] = await db
      .insert(admissions)
      .values({
        reference,
        sessionId: body.sessionId ?? null,
        studentName: body.studentName,
        fatherName: body.fatherName,
        dateOfBirth: body.dateOfBirth,
        gender: body.gender,
        bForm: body.bForm,
        previousClass: body.previousClass,
        classAppliedId: body.classAppliedId,
        previousSchool: body.previousSchool,
        guardianName: body.guardianName,
        relationship: body.relationship,
        contactNumber: body.contactNumber,
        alternateContact: body.alternateContact,
        address: body.address,
        photoUrl: body.photoUrl,
        status: body.status,
        remarks: body.remarks,
        createdBy: user.id,
      })
      .returning();

    if (body.documents.length) {
      await db.insert(admissionDocuments).values(
        body.documents.map((d) => ({
          admissionId: created!.id,
          docType: d.docType,
          fileName: d.fileName,
          fileUrl: d.fileUrl,
        })),
      );
    }

    await logActivity({
      user,
      action: "ADMISSION_CREATED",
      entity: "admissions",
      entityId: created!.id,
      description: `Admission ${reference} submitted for ${body.studentName} (${classRow.name}).`,
    });

    return { admission: created };
  });
}
