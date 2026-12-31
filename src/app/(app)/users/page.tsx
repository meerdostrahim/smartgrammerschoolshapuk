"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, Plus, ShieldCheck, Trash2, UserCog } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Spinner,
  StatusBadge,
  TableShell,
  api,
  tdClass,
  thClass,
  useToast,
} from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

type ManagedUser = {
  id: number;
  fullName: string;
  email: string;
  status: string;
  roleCode: string;
  roleName: string;
  lastLoginAt: string | null;
  createdAt: string;
  permissions: string[];
};

type PermissionDef = { code: string; module: string; label: string };
type RoleDef = { id: number; code: string; name: string; description: string | null; ceiling: string[] };

export default function UsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [permissions, setPermissions] = useState<PermissionDef[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", password: "", roleCode: "recripter", status: "active" });
  const [checked, setChecked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ users: ManagedUser[]; permissions: PermissionDef[]; roles: RoleDef[] }>("/api/users");
      setUsers(res.users);
      setPermissions(res.permissions);
      setRoles(res.roles);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load users");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, PermissionDef[]>();
    for (const permission of permissions) {
      const list = map.get(permission.module) ?? [];
      list.push(permission);
      map.set(permission.module, list);
    }
    return [...map.entries()].map(([module, items]) => ({ module, items }));
  }, [permissions]);

  const ceiling = useMemo(() => roles.find((r) => r.code === form.roleCode)?.ceiling ?? [], [roles, form.roleCode]);

  function openCreate() {
    setEditing(null);
    setForm({ fullName: "", email: "", password: "", roleCode: "recripter", status: "active" });
    setChecked(roles.find((r) => r.code === "recripter")?.ceiling ?? []);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(user: ManagedUser) {
    setEditing(user);
    setForm({
      fullName: user.fullName,
      email: user.email,
      password: "",
      roleCode: user.roleCode,
      status: user.status,
    });
    const roleCeiling = roles.find((r) => r.code === user.roleCode)?.ceiling ?? [];
    setChecked(user.roleCode === "super_admin" ? roleCeiling : user.permissions);
    setFormError(null);
    setModalOpen(true);
  }

  function changeRole(roleCode: string) {
    setForm((f) => ({ ...f, roleCode }));
    setChecked(roles.find((r) => r.code === roleCode)?.ceiling ?? []);
  }

  function togglePermission(code: string) {
    setChecked((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!form.fullName.trim() || !form.email.trim()) {
      setFormError("Full name and email address are required.");
      return;
    }
    if (!editing && form.password.length < 8) {
      setFormError("Password must be at least 8 characters long.");
      return;
    }
    if (editing && form.password && form.password.length < 8) {
      setFormError("Password must be at least 8 characters long.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        roleCode: form.roleCode,
        status: form.status,
        permissions: form.roleCode === "super_admin" ? [] : checked.filter((c) => ceiling.includes(c)),
      };
      if (form.password) payload.password = form.password;

      if (editing) {
        await api(`/api/users/${editing.id}`, { method: "PATCH", json: payload });
        toast.success(`${form.fullName} updated.`);
      } else {
        await api("/api/users", { json: payload });
        toast.success(`${form.fullName} created with ${(payload.permissions as string[]).length} privileges.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the user.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(user: ManagedUser) {
    try {
      await api(`/api/users/${user.id}`, {
        method: "PATCH",
        json: { status: user.status === "active" ? "inactive" : "active" },
      });
      toast.success(`${user.fullName} is now ${user.status === "active" ? "deactivated" : "active"}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update the account status");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/api/users/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`${deleteTarget.fullName} deleted.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the user.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card-shadow flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-navy">User &amp; Privilege Management</h2>
          <p className="mt-1 text-xs text-slate-500">
            Create Principal and Recripter accounts, control account status and assign individual privileges. Role limits
            are always enforced on the server.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => load()}>
            Refresh
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Create User
          </Button>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading user accounts..." />
      ) : users.length === 0 ? (
        <div className="card-shadow rounded-2xl border border-line bg-white">
          <EmptyState icon={<UserCog className="h-5 w-5" />} title="No user accounts" message="Create your first user account." />
        </div>
      ) : (
        <TableShell>
          <table className="min-w-full">
            <thead className="bg-navy">
              <tr>
                <th className={thClass}>Full Name</th>
                <th className={thClass}>Email</th>
                <th className={thClass}>Role</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Privileges</th>
                <th className={thClass}>Created</th>
                <th className={thClass}>Last Login</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-mist/60">
                  <td className={`${tdClass} font-semibold text-navy`}>{user.fullName}</td>
                  <td className={tdClass}>{user.email}</td>
                  <td className={tdClass}>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-navy/20 bg-navy/5 px-2.5 py-1 text-[11px] font-semibold text-navy">
                      <ShieldCheck className="h-3 w-3" /> {user.roleName}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <StatusBadge status={user.status === "active" ? "Active" : "Inactive"} />
                  </td>
                  <td className={tdClass}>
                    {user.roleCode === "super_admin" ? "All modules" : `${user.permissions.length} privileges`}
                  </td>
                  <td className={tdClass}>{formatDateTime(user.createdAt)}</td>
                  <td className={tdClass}>{formatDateTime(user.lastLoginAt)}</td>
                  <td className={`${tdClass} text-right`}>
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openEdit(user)}>
                        <KeyRound className="h-3.5 w-3.5" /> Manage
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => toggleStatus(user)}>
                        {user.status === "active" ? "Deactivate" : "Activate"}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(user)}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                        title="Delete user"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Manage Account • ${editing.fullName}` : "Create New User"}
        subtitle="Privileges can never exceed the limits of the selected role."
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              {editing ? "Save changes" : "Create user"}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-5">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </Field>
            <Field label="Email Address" required>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </Field>
            <Field label={editing ? "New Password (optional)" : "Password"} required={!editing} hint="Minimum 8 characters">
              <Input
                type="text"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editing ? "Leave blank to keep the current password" : "At least 8 characters"}
              />
            </Field>
            <Field label="Role" required>
              <Select value={form.roleCode} onChange={(e) => changeRole(e.target.value)}>
                {roles.map((role) => (
                  <option key={role.code} value={role.code}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Account Status" required>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-navy">Privileges</h4>
              {form.roleCode === "super_admin" ? (
                <span className="text-xs text-slate-500">Super Admin always has full access to every module.</span>
              ) : (
                <span className="text-xs text-slate-500">
                  {checked.filter((c) => ceiling.includes(c)).length} of {ceiling.length} role privileges selected
                </span>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {grouped.map((group) => {
                const items = group.items.filter((item) => ceiling.includes(item.code));
                if (!items.length) return null;
                return (
                  <div key={group.module} className="rounded-xl border border-line bg-mist/60 p-3">
                    <p className="mb-2 text-[11px] font-semibold tracking-wide text-navy uppercase">{group.module}</p>
                    <div className="space-y-1.5">
                      {items.map((item) => (
                        <label key={item.code} className="flex items-center gap-2 text-sm text-slate-600">
                          <input
                            type="checkbox"
                            checked={form.roleCode === "super_admin" ? true : checked.includes(item.code)}
                            disabled={form.roleCode === "super_admin"}
                            onChange={() => togglePermission(item.code)}
                            className="h-4 w-4 rounded accent-[#011658]"
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {ceiling.length === 0 && (
              <p className="text-xs text-slate-500">This role has no additional privileges to assign.</p>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete user account"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.fullName} (${deleteTarget.email})? The account is deactivated immediately and all sessions are terminated.`
            : ""
        }
        confirmLabel="Delete user"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
