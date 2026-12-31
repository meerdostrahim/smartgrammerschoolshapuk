import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, destroySession, getCurrentUser, isNoDbMode } from "@/lib/auth";
import { handle, logActivity } from "@/lib/http";
import { getMockStore } from "@/lib/mock-data";

export const dynamic = "force-dynamic";

export async function POST() {
  return handle(async () => {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const user = await getCurrentUser();
    if (token) await destroySession(token);
    if (user) {
      if (isNoDbMode()) {
        const store = getMockStore();
        store.activity.unshift({
          id: ++store.counters.nextId,
          userName: user.fullName,
          role: user.roleName,
          action: "LOGOUT",
          description: `${user.fullName} signed out.`,
          createdAt: new Date().toISOString(),
        });
      } else {
        await logActivity({
          user,
          action: "LOGOUT",
          entity: "auth",
          entityId: user.id,
          description: `${user.fullName} signed out.`,
        });
      }
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set({ name: SESSION_COOKIE, value: "", path: "/", maxAge: 0 });
    return res;
  });
}
