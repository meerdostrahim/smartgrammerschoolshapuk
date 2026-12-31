import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, sections, students } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, nextNumber, paging, readJson, searchParamsOf } from "@/lib/http";
import { studentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Paginated student registry with search + class / section / status filters. */
export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("students.view");
    const params = searchParamsOf(req);

    if (isNoDbMode()) {
      const store = getMockStore();
      const mapRow = (s: (typeof store.students)[number]) => ({
        ...s,
        className: store.classes.find((c) => c.id === s.classId)?.name ?? null,
        sectionName: store.sections.find((sec) => sec.id === s.sectionId)?.name ?? null,
      });
      if (params.get("all") === "1") {
        return { students: store.students.map(mapRow) };
      }
      const { page, pageSize, offset } = paging(params, 10);
      const q = params.get("q")?.trim().toLowerCase();
      const classId = Number(params.get("classId") ?? 0);
      const sectionId = Number(params.get("sectionId") ?? 0);
      const status = params.get("status");
      let rows = store.students.map(mapRow);
      if (q) {
        rows = rows.filter(
          (r) =>
            r.fullName.toLowerCase().includes(q) ||
            r.rollNo.toLowerCase().includes(q) ||
            r.fatherName.toLowerCase().includes(q) ||
            (r.contactNumber ?? "").toLowerCase().includes(q),
        );
      }
      if (classId > 0) rows = rows.filter((r) => r.classId === classId);
      if (sectionId > 0) rows = rows.filter((r) => r.sectionId === sectionId);
      if (status && status !== "all") rows = rows.filter((r) => r.status === status);
      const total = rows.length;
      return {
        items: rows.slice(offset, offset + pageSize),
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
      };
    }

    if (params.get("all") === "1") {
      const rows = await db
        .select({
          id: students.id,
          rollNo: students.rollNo,
          fullName: students.fullName,
          fatherName: students.fatherName,
          classId: students.classId,
          sectionId: students.sectionId,
          className: classes.name,
          sectionName: sections.name,
        })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id))
        .leftJoin(sections, eq(students.sectionId, sections.id))
        .where(isNull(students.deletedAt))
        .orderBy(asc(students.rollNo))
        .limit(1000);
      return { students: rows };
    }

    const { page, pageSize, offset } = paging(params, 10);
    const q = params.get("q")?.trim();
    const classId = Number(params.get("classId") ?? 0);
    const sectionId = Number(params.get("sectionId") ?? 0);
    const status = params.get("status");

    const filters = [isNull(students.deletedAt)];
    if (q) {
      const like = `%${q}%`;
      filters.push(
        or(
          ilike(students.fullName, like),
          ilike(students.rollNo, like),
          ilike(students.fatherName, like),
          ilike(students.contactNumber, like),
        )!,
      );
    }
    if (classId > 0) filters.push(eq(students.classId, classId));
    if (sectionId > 0) filters.push(eq(students.sectionId, sectionId));
    if (status && status !== "all") filters.push(eq(students.status, status));

    const where = and(...filters);

    const [items, totalRow] = await Promise.all([
      db
        .select({
          id: students.id,
          rollNo: students.rollNo,
          fullName: students.fullName,
          fatherName: students.fatherName,
          gender: students.gender,
          dateOfBirth: students.dateOfBirth,
          classId: students.classId,
          sectionId: students.sectionId,
          className: classes.name,
          sectionName: sections.name,
          contactNumber: students.contactNumber,
          guardianContact: students.guardianContact,
          photoUrl: students.photoUrl,
          admissionDate: students.admissionDate,
          status: students.status,
          createdAt: students.createdAt,
        })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id))
        .leftJoin(sections, eq(students.sectionId, sections.id))
        .where(where)
        .orderBy(desc(students.id))
        .limit(pageSize)
        .offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(students).where(where),
    ]);

    const total = totalRow[0]?.count ?? 0;
    return { items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
  });
}

/** Register a new student and allocate the next never-reused roll number. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requirePermission("students.add");
    const body = await readJson(req, studentSchema);

    if (isNoDbMode()) {
      const store = getMockStore();
      store.counters.student += 1;
      const id = ++store.counters.nextId;
      const rollNo = `SGSPK-${String(store.counters.student).padStart(3, "0")}`;
      const created = {
        id,
        rollNo,
        fullName: body.fullName,
        fatherName: body.fatherName,
        cnic: body.cnic ?? null,
        dateOfBirth: body.dateOfBirth ?? null,
        gender: body.gender,
        classId: body.classId,
        sectionId: body.sectionId ?? null,
        address: body.address ?? null,
        contactNumber: body.contactNumber ?? null,
        guardianContact: body.guardianContact ?? null,
        photoUrl: body.photoUrl ?? null,
        admissionDate: body.admissionDate ?? new Date().toISOString().slice(0, 10),
        status: body.status,
        createdAt: new Date().toISOString(),
      };
      store.students.push(created);
      return { student: created };
    }

    const classRow = (await db.select().from(classes).where(eq(classes.id, body.classId)).limit(1))[0];
    if (!classRow) throw new ApiError(400, "Selected class does not exist.");
    if (body.sectionId) {
      const sectionRow = (await db.select().from(sections).where(eq(sections.id, body.sectionId)).limit(1))[0];
      if (!sectionRow || sectionRow.classId !== body.classId) {
        throw new ApiError(400, "Selected section does not belong to the chosen class.");
      }
    }

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const rollNo = await nextNumber("student", "SGSPK-");
      try {
        const [created] = await db
          .insert(students)
          .values({
            rollNo,
            fullName: body.fullName,
            fatherName: body.fatherName,
            cnic: body.cnic,
            dateOfBirth: body.dateOfBirth,
            gender: body.gender,
            classId: body.classId,
            sectionId: body.sectionId ?? null,
            address: body.address,
            contactNumber: body.contactNumber,
            guardianContact: body.guardianContact,
            photoUrl: body.photoUrl,
            admissionDate: body.admissionDate ?? new Date().toISOString().slice(0, 10),
            status: body.status,
            createdBy: user.id,
          })
          .returning();

        await logActivity({
          user,
          action: "STUDENT_CREATED",
          entity: "students",
          entityId: created!.id,
          description: `Registered ${created!.fullName} (${rollNo}) in ${classRow.name}.`,
        });
        return { student: created };
      } catch (err) {
        lastError = err;
        const pgErr = err as { code?: string };
        if (pgErr?.code !== "23505") throw err;
      }
    }
    throw lastError instanceof Error ? lastError : new ApiError(500, "Unable to allocate a unique roll number.");
  });
}
