import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { permissions, roles, sessions, userPermissions, users } from "@/db/schema";
import { hashPassword, requirePermission } from "@/lib/auth";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { ROLE_CEILING, ROLE_LABELS, isRoleCode, type RoleCode } from "@/lib/permissions";
import { userUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function loadUser(id: number) {
  const rows = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      status: users.status,
      roleId: users.roleId,
      roleCode: roles.code,
      roleName: roles.name,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requirePermission("users.manage");
    const { id } = await ctx.params;
    const user = await loadUser(Number(id));
    if (!user) throw new ApiError(404, "User not found");
    const grants = await db
      .select({ code: permissions.code })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(eq(userPermissions.userId, user.id));
    return { user: { ...user, permissions: grants.map((g) => g.code) } };
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requirePermission("users.manage");
    const { id } = await ctx.params;
    const userId = Number(id);
    const target = await loadUser(userId);
    if (!target) throw new ApiError(404, "User not found");

    const body = await readJson(req, userUpdateSchema);
    const updates: Record<string, unknown> = { updatedAt: new Date() };

    if (body.fullName !== undefined) updates.fullName = body.fullName;
    if (body.email !== undefined) {
      const clash = await db
        .select({ id: users.id })
        .from(users)
        .where(and(sql`lower(${users.email}) = ${body.email.toLowerCase()}`, ne(users.id, userId)))
        .limit(1);
      if (clash.length) throw new ApiError(409, "Another account already uses this email address.");
      updates.email = body.email.toLowerCase();
    }
    if (body.status !== undefined) {
      if (body.status === "inactive" && userId === actor.id) {
        throw new ApiError(400, "You cannot deactivate your own account.");
      }
      updates.status = body.status;
    }
    if (body.password) updates.passwordHash = hashPassword(body.password);

    let newRoleCode: RoleCode | null = null;
    if (body.roleCode !== undefined) {
      const roleRows = await db.select().from(roles).where(eq(roles.code, body.roleCode)).limit(1);
      if (!roleRows[0]) throw new ApiError(400, "Selected role does not exist.");
      newRoleCode = body.roleCode;
      updates.roleId = roleRows[0].id;
      if (target.roleCode === "super_admin" && newRoleCode !== "super_admin") {
        if (userId === actor.id) throw new ApiError(400, "You cannot change your own Super Admin role.");
        const [others] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .innerJoin(roles, eq(users.roleId, roles.id))
          .where(and(eq(roles.code, "super_admin"), isNull(users.deletedAt), ne(users.id, userId), eq(users.status, "active")));
        if ((others?.count ?? 0) === 0) throw new ApiError(400, "At least one active Super Admin must remain.");
      }
    }

    await db.update(users).set(updates).where(eq(users.id, userId));

    if (body.status === "inactive") {
      await db.delete(sessions).where(eq(sessions.userId, userId));
    }
    if (body.password) {
      await db.delete(sessions).where(eq(sessions.userId, userId));
    }

    const roleCode = newRoleCode ?? (isRoleCode(target.roleCode) ? target.roleCode : "recripter");
    let granted: string[] | null = null;
    if (body.permissions !== undefined) {
      const ceiling = ROLE_CEILING[roleCode];
      granted = roleCode === "super_admin" ? [] : body.permissions.filter((p) => ceiling.includes(p));
      await db.delete(userPermissions).where(eq(userPermissions.userId, userId));
      if (granted.length) {
        const permRows = await db.select().from(permissions);
        const values = granted
          .map((code) => permRows.find((p) => p.code === code))
          .filter((p): p is (typeof permRows)[number] => Boolean(p))
          .map((p) => ({ userId, permissionId: p.id }));
        if (values.length) await db.insert(userPermissions).values(values);
      }
    } else if (newRoleCode) {
      // role changed without an explicit privilege payload: reset to the role defaults
      await db.delete(userPermissions).where(eq(userPermissions.userId, userId));
      const ceiling = ROLE_CEILING[roleCode];
      granted = roleCode === "super_admin" ? [] : [...ceiling];
      if (granted.length) {
        const permRows = await db.select().from(permissions);
        const values = granted
          .map((code) => permRows.find((p) => p.code === code))
          .filter((p): p is (typeof permRows)[number] => Boolean(p))
          .map((p) => ({ userId, permissionId: p.id }));
        if (values.length) await db.insert(userPermissions).values(values);
      }
    }

    await logActivity({
      user: actor,
      action: "USER_UPDATED",
      entity: "users",
      entityId: userId,
      description: `Updated account ${target.email}${body.password ? " (password reset)" : ""}${
        granted ? ` with ${granted.length} privileges` : ""
      }.`,
    });

    const updated = await loadUser(userId);
    return { user: updated, permissions: granted };
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requirePermission("users.manage");
    const { id } = await ctx.params;
    const userId = Number(id);
    if (userId === actor.id) throw new ApiError(400, "You cannot delete your own account.");

    const target = await loadUser(userId);
    if (!target) throw new ApiError(404, "User not found");

    if (target.roleCode === "super_admin") {
      const [others] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(and(eq(roles.code, "super_admin"), isNull(users.deletedAt), ne(users.id, userId)));
      if ((others?.count ?? 0) === 0) throw new ApiError(400, "At least one Super Admin must remain.");
    }

    await db.delete(sessions).where(eq(sessions.userId, userId));
    await db
      .update(users)
      .set({ deletedAt: new Date(), status: "inactive", updatedAt: new Date() })
      .where(eq(users.id, userId));

    await logActivity({
      user: actor,
      action: "USER_DELETED",
      entity: "users",
      entityId: userId,
      description: `Deleted ${ROLE_LABELS[target.roleCode as RoleCode] ?? target.roleCode} account ${target.email}.`,
    });

    return { ok: true };
  });
}
