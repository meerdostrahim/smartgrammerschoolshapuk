import { NextResponse } from "next/server";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getMockStore } from "@/lib/mock-data";

export const dynamic = "force-dynamic";

/** Super Admin only - export a full JSON snapshot of the local ERP store. */
export async function GET() {
  return handle(async () => {
    const user = await requirePermission("settings.manage");
    if (isNoDbMode()) {
      const store = getMockStore();
      const safeUsers = store.users.map(({ passwordHash: _passwordHash, ...u }) => u);
      const snapshot = {
        exportedAt: new Date().toISOString(),
        exportedBy: user.fullName,
        mode: "offline-local",
        school: store.school,
        classes: store.classes,
        sections: store.sections,
        sessions: store.sessions,
        students: store.students,
        admissions: store.admissions,
        fees: store.fees,
        challans: store.challans,
        results: store.results,
        subjects: store.subjects,
        timetables: store.timetables,
        users: safeUsers,
        activity: store.activity,
      };
      const fileName = `sgst-backup-${new Date().toISOString().slice(0, 10)}.json`;
      return new NextResponse(JSON.stringify(snapshot, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileName}"`,
        },
      });
    }
    return { ok: true, message: "PostgreSQL backup export requires pg_dump on the host server." };
  });
}
