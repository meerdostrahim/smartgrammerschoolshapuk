import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { loginAttempts, roles, users } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { SESSION_COOKIE, createSession, isNoDbMode, verifyPassword } from "@/lib/auth";
import { ApiError, clientIp, handle, logActivity, readJson } from "@/lib/http";
import { getMockStore } from "@/lib/mock-data";
import { loginSchema } from "@/lib/validation";
import { ROLE_LABELS, isRoleCode } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 5;
const WINDOW_MINUTES = 10;

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson(req, loginSchema);
    const email = body.email.toLowerCase();

    if (isNoDbMode()) {
      const store = getMockStore();
      const user = store.users.find((u) => u.email.toLowerCase() === email);
      if (!user || !verifyPassword(body.password, user.passwordHash)) {
        throw new ApiError(401, "Invalid email address or password.");
      }
      if (user.status !== "active") {
        throw new ApiError(403, "This account has been deactivated. Please contact the Super Admin.");
      }
      user.lastLoginAt = new Date().toISOString();
      const session = await createSession(user.id, body.remember);
      store.activity.unshift({
        id: ++store.counters.nextId,
        userName: user.fullName,
        role: user.roleName,
        action: "LOGIN",
        description: `${user.fullName} signed in as ${ROLE_LABELS[user.roleCode]}.`,
        createdAt: new Date().toISOString(),
      });
      const res = NextResponse.json({
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          roleCode: user.roleCode,
          roleName: user.roleName,
        },
        redirectTo: "/dashboard",
      });
      res.cookies.set({
        name: SESSION_COOKIE,
        value: session.token,
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: session.days * 24 * 60 * 60,
        secure: process.env.COOKIE_SECURE === "true",
      });
      return res;
    }

    await ensureSeeded();
    const ip = clientIp(req);

    const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
    const [attempts] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(loginAttempts)
      .where(and(eq(loginAttempts.email, email), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, since)));

    if ((attempts?.count ?? 0) >= MAX_ATTEMPTS) {
      throw new ApiError(
        429,
        `Too many failed sign-in attempts. Please try again in ${WINDOW_MINUTES} minutes.`,
      );
    }

    const found = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        passwordHash: users.passwordHash,
        status: users.status,
        roleCode: roles.code,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);

    const user = found[0];
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      await db.insert(loginAttempts).values({ email, ip, success: false });
      throw new ApiError(401, "Invalid email address or password.");
    }
    if (user.status !== "active") {
      await db.insert(loginAttempts).values({ email, ip, success: false });
      throw new ApiError(403, "This account has been deactivated. Please contact the Super Admin.");
    }

    await db.insert(loginAttempts).values({ email, ip, success: true });
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    const session = await createSession(user.id, body.remember);
    const roleCode = isRoleCode(user.roleCode) ? user.roleCode : "recripter";

    await logActivity({
      user: { id: user.id, fullName: user.fullName, roleCode },
      action: "LOGIN",
      entity: "auth",
      entityId: user.id,
      description: `${user.fullName} signed in as ${ROLE_LABELS[roleCode]}.`,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        roleCode,
        roleName: user.roleName,
      },
      redirectTo: "/dashboard",
    });
    res.cookies.set({
      name: SESSION_COOKIE,
      value: session.token,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: session.days * 24 * 60 * 60,
      secure: process.env.COOKIE_SECURE === "true",
    });
    return res;
  });
}
