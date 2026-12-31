import { asc, eq, isNull, and, sql } from "drizzle-orm";
import { db } from "@/db";
import { permissions, roles, userPermissions, users } from "@/db/schema";
import { hashPassword, isNoDbMode, requirePermission } from "@/lib/auth";
import { getMockMeta, getMockStore } from "@/lib/mock-data";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { ROLE_CEILING, ROLE_LABELS, isRoleCode, type RoleCode } from "@/lib/permissions";
import { userCreateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Super Admin only - list every user account with role and granted privileges. */
export async function GET() {
  return handle(async () => {
    await requirePermission("users.manage");

    if (isNoDbMode()) {
      const meta = getMockMeta();
      return {
        users: getMockStore().users.map(({ passwordHash: _passwordHash, ...u }) => u),
        permissions: meta.permissions,
        roles: meta.roles,
      };
    }

    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        status: users.status,
        roleCode: roles.code,
        roleName: roles.name,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(isNull(users.deletedAt))
      .orderBy(asc(users.id));

    const grants = await db
      .select({ userId: userPermissions.userId, code: permissions.code })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id));

    const permRows = await db.select().from(permissions).orderBy(asc(permissions.sortOrder));
    const roleRows = await db.select().from(roles).orderBy(asc(roles.id));

    return {
      users: rows.map((u) => ({
        ...u,
        permissions: grants.filter((g) => g.userId === u.id).map((g) => g.code),
      })),
      permissions: permRows.map((p) => ({ code: p.code, module: p.module, label: p.label })),
      roles: roleRows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        ceiling: isRoleCode(r.code) ? ROLE_CEILING[r.code as RoleCode] : [],
      })),
    };
  });
}

/** Super Admin only - create a Principal or Recripter (or another Super Admin) account. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requirePermission("users.manage");
    const body = await readJson(req, userCreateSchema);

    const roleRows = await db.select().from(roles).where(eq(roles.code, body.roleCode)).limit(1);
    const role = roleRows[0];
    if (!role) throw new ApiError(400, "Selected role does not exist.");

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${body.email.toLowerCase()}`)
      .limit(1);
    if (existing.length) throw new ApiError(409, "A user with this email address already exists.");

    const ceiling = ROLE_CEILING[body.roleCode];
    const granted = body.roleCode === "super_admin" ? [] : body.permissions.filter((p) => ceiling.includes(p));

    const [created] = await db
      .insert(users)
      .values({
        fullName: body.fullName,
        email: body.email.toLowerCase(),
        passwordHash: hashPassword(body.password),
        roleId: role.id,
        status: body.status,
      })
      .returning({ id: users.id, fullName: users.fullName, email: users.email });

    if (granted.length) {
      const permRows = await db.select().from(permissions);
      const values = granted
        .map((code) => permRows.find((p) => p.code === code))
        .filter((p): p is (typeof permRows)[number] => Boolean(p))
        .map((p) => ({ userId: created!.id, permissionId: p.id }));
      if (values.length) await db.insert(userPermissions).values(values);
    }

    await logActivity({
      user: actor,
      action: "USER_CREATED",
      entity: "users",
      entityId: created!.id,
      description: `Created ${ROLE_LABELS[body.roleCode]} account for ${body.email} with ${granted.length} privileges.`,
    });

    return { user: created, permissions: granted };
  });
}

export const runtime = "nodejs";
