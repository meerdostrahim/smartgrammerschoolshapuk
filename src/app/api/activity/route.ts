import { desc } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";
import { isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockStore } from "@/lib/mock-data";
import { handle, searchParamsOf } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requirePermission("activity.view");
    if (isNoDbMode()) return { logs: getMockStore().activity };
    const params = searchParamsOf(req);
    const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? 20) || 20));
    const rows = await db.select().from(activityLogs).orderBy(desc(activityLogs.id)).limit(limit);
    return { logs: rows };
  });
}
