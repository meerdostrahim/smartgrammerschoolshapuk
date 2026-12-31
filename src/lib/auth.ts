import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { permissions, roles, sessions, userPermissions, users } from "@/db/schema";
import { ALL_PERMISSIONS, ROLE_CEILING, ROLE_DEFAULTS, isRoleCode, type RoleCode } from "./permissions";
import { ApiError } from "./http";
import { getMockStore } from "./mock-data";

export const SESSION_COOKIE = "sgst_session";

export type SessionUser = {
  id: number;
  fullName: string;
  email: string;
  roleCode: RoleCode;
  roleName: string;
  status: string;
  permissions: string[];
};

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(plain, hash);
  } catch {
    return false;
  }
}

export function effectivePermissions(roleCode: RoleCode, granted: string[]): string[] {
  if (roleCode === "super_admin") return [...ALL_PERMISSIONS];
  const ceiling = ROLE_CEILING[roleCode] ?? [];
  const base = granted.length ? granted : ROLE_DEFAULTS[roleCode];
  return base.filter((code) => ceiling.includes(code));
}

export function isNoDbMode(): boolean {
  return !process.env.DATABASE_URL;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  if (isNoDbMode()) {
    try {
      const store = await cookies();
      const token = store.get(SESSION_COOKIE)?.value;
      if (!token) return null;
      const mockStore = getMockStore();
      const entry = mockStore.authSessions[token];
      if (!entry || entry.expiresAt <= Date.now()) {
        if (entry) delete mockStore.authSessions[token];
        return null;
      }
      const user = mockStore.users.find((u) => u.id === entry.userId && u.status === "active");
      if (!user) return null;
      return {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        status: user.status,
        roleCode: user.roleCode,
        roleName: user.roleName,
        permissions: effectivePermissions(user.roleCode, user.permissions),
      };
    } catch {
      return null;
    }
  }
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        status: users.status,
        roleCode: roles.code,
        roleName: roles.name,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date()), isNull(users.deletedAt)))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    if (row.status !== "active") return null;
    if (!isRoleCode(row.roleCode)) return null;

    const granted = await db
      .select({ code: permissions.code })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(eq(userPermissions.userId, row.id));

    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      status: row.status,
      roleCode: row.roleCode,
      roleName: row.roleName,
      permissions: effectivePermissions(
        row.roleCode,
        granted.map((g) => g.code),
      ),
    };
  } catch (err) {
    console.error("[auth] session lookup failed", err);
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Authentication required. Please sign in again.");
  return user;
}

export async function requirePermission(code: string): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.permissions.includes(code)) {
    throw new ApiError(403, `Access denied: your account does not have the "${code}" privilege.`);
  }
  return user;
}

export function hasPermission(user: SessionUser | null | undefined, code: string): boolean {
  return !!user && user.permissions.includes(code);
}

export async function createSession(userId: number, remember: boolean) {
  const token = randomBytes(32).toString("hex");
  const days = remember ? 30 : 1;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  if (isNoDbMode()) {
    getMockStore().authSessions[token] = { userId, expiresAt: expiresAt.getTime() };
    return { token, expiresAt, days };
  }
  await db.insert(sessions).values({ token, userId, expiresAt });
  return { token, expiresAt, days };
}

export async function destroySession(token: string) {
  if (isNoDbMode()) {
    delete getMockStore().authSessions[token];
    return;
  }
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function purgeExpiredSessions() {
  try {
    await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  } catch {
    /* non critical */
  }
}
