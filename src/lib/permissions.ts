export type RoleCode = "super_admin" | "principal" | "recripter";

export const ROLE_DEFS: { code: RoleCode; name: string; description: string }[] = [
  {
    code: "super_admin",
    name: "Super Admin",
    description: "Complete control over every module, users, permissions and system settings.",
  },
  {
    code: "principal",
    name: "Principal",
    description: "Administrative viewing and editing privileges. Cannot delete records or manage users.",
  },
  {
    code: "recripter",
    name: "Recripter",
    description: "Daily school office operations: registration, admissions, fees, challans and result entry.",
  },
];

export const PERMISSION_DEFS: { code: string; module: string; label: string }[] = [
  { code: "students.view", module: "Student Management", label: "View Student" },
  { code: "students.add", module: "Student Management", label: "Add Student" },
  { code: "students.edit", module: "Student Management", label: "Edit Student" },
  { code: "students.delete", module: "Student Management", label: "Delete Student" },

  { code: "admissions.view", module: "Admission", label: "View Admission" },
  { code: "admissions.add", module: "Admission", label: "Add Admission" },
  { code: "admissions.edit", module: "Admission", label: "Edit Admission" },
  { code: "admissions.delete", module: "Admission", label: "Delete Admission" },

  { code: "fees.view", module: "Fees", label: "View Fee" },
  { code: "fees.add", module: "Fees", label: "Add Fee" },
  { code: "fees.edit", module: "Fees", label: "Edit Fee" },
  { code: "fees.delete", module: "Fees", label: "Delete Fee" },
  { code: "fees.generate_challan", module: "Fees", label: "Generate Challan" },

  { code: "results.view", module: "Results", label: "View Result" },
  { code: "results.add", module: "Results", label: "Add Result" },
  { code: "results.edit", module: "Results", label: "Edit Result" },
  { code: "results.delete", module: "Results", label: "Delete Result" },

  { code: "timetable.view", module: "Timetable", label: "View Timetable" },
  { code: "timetable.configure", module: "Timetable", label: "Configure Timetable" },
  { code: "timetable.generate", module: "Timetable", label: "Generate Timetable" },
  { code: "timetable.edit", module: "Timetable", label: "Edit Timetable" },
  { code: "timetable.delete", module: "Timetable", label: "Delete Timetable" },

  { code: "reports.view", module: "Reports", label: "View Reports" },
  { code: "users.manage", module: "User Management", label: "Manage Users & Privileges" },
  { code: "settings.manage", module: "Settings", label: "Manage System Settings" },
  { code: "activity.view", module: "User Management", label: "View Activity Logs" },
];

export const ALL_PERMISSIONS: string[] = PERMISSION_DEFS.map((p) => p.code);

/**
 * Hard ceiling per role. A user can never receive a permission that is not in
 * their role ceiling, even if a stale row exists in user_permissions.
 */
export const ROLE_CEILING: Record<RoleCode, string[]> = {
  super_admin: ALL_PERMISSIONS,
  principal: [
    "students.view",
    "students.edit",
    "admissions.view",
    "admissions.edit",
    "fees.view",
    "results.view",
    "timetable.view",
    "timetable.generate",
    "timetable.edit",
    "reports.view",
  ],
  recripter: [
    "students.view",
    "students.add",
    "admissions.view",
    "admissions.add",
    "fees.view",
    "fees.add",
    "fees.generate_challan",
    "results.view",
    "results.add",
    "timetable.view",
  ],
};

export const ROLE_DEFAULTS: Record<RoleCode, string[]> = {
  super_admin: ALL_PERMISSIONS,
  principal: ROLE_CEILING.principal,
  recripter: ROLE_CEILING.recripter,
};

export const ROLE_LABELS: Record<RoleCode, string> = {
  super_admin: "Super Admin",
  principal: "Principal",
  recripter: "Recripter",
};

export function isRoleCode(value: string): value is RoleCode {
  return value === "super_admin" || value === "principal" || value === "recripter";
}

export function permissionLabel(code: string): string {
  return PERMISSION_DEFS.find((p) => p.code === code)?.label ?? code;
}

export function groupedPermissions(): { module: string; items: { code: string; label: string }[] }[] {
  const map = new Map<string, { code: string; label: string }[]>();
  for (const p of PERMISSION_DEFS) {
    const list = map.get(p.module) ?? [];
    list.push({ code: p.code, label: p.label });
    map.set(p.module, list);
  }
  return [...map.entries()].map(([module, items]) => ({ module, items }));
}
