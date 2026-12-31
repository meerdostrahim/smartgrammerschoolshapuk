"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  ChevronRight,
  FilePlus2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { api } from "@/components/ui";

export type ShellUser = {
  id: number;
  fullName: string;
  email: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
};

type ActivityItem = {
  id: number;
  userName: string;
  action: string;
  description: string | null;
  createdAt: string;
};

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: null },
  { href: "/students", label: "Students", icon: GraduationCap, permission: "students.view" },
  { href: "/admissions", label: "Admissions", icon: FilePlus2, permission: "admissions.view" },
  { href: "/fees", label: "Fees & Challans", icon: Wallet, permission: "fees.view" },
  { href: "/fees/collect", label: "Collect Fee", icon: Wallet, permission: "fees.view" },
  { href: "/ledger", label: "Financial Ledger", icon: BarChart3, permission: "fees.view" },
  { href: "/families", label: "Family Accounts", icon: Users, permission: "students.view" },
  { href: "/certificates", label: "Certificates", icon: Award, permission: "students.view" },
  { href: "/results", label: "Results", icon: Award, permission: "results.view" },
  { href: "/timetable", label: "Timetable", icon: CalendarDays, permission: "timetable.view" },
  { href: "/users", label: "User Management", icon: Users, permission: "users.manage" },
  { href: "/reports", label: "Reports", icon: BarChart3, permission: "reports.view" },
  { href: "/backups", label: "Backup & Restore", icon: Settings, permission: "settings.manage" },
  { href: "/settings", label: "Settings", icon: Settings, permission: "settings.manage" },
] as const;

const ROLE_BADGE: Record<string, string> = {
  super_admin: "Super Admin",
  principal: "Principal",
  recripter: "Recripter",
};

export default function AppShell({
  user,
  school,
  children,
}: {
  user: ShellUser;
  school: { name: string; shortName: string; logoUrl: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [query, setQuery] = useState("");

  const items = useMemo(
    () => NAV.filter((item) => !item.permission || user.permissions.includes(item.permission)),
    [user.permissions],
  );

  const current = items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
    setMenuOpen(false);
    setBellOpen(false);
  }

  useEffect(() => {
    if (!user.permissions.includes("activity.view")) return;
    api<{ logs: ActivityItem[] }>("/api/activity?limit=8")
      .then((data) => setActivity(data.logs ?? []))
      .catch(() => undefined);
  }, [pathname, user.permissions]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    if (user.permissions.includes("students.view")) {
      router.push(`/students?q=${encodeURIComponent(query.trim())}`);
    } else {
      router.push("/dashboard");
    }
    setQuery("");
  }

  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-mist lg:flex">
      {/* sidebar */}
      <aside
        className={`no-print sidebar-bg fixed inset-y-0 left-0 z-40 flex w-68 max-w-[85vw] flex-col border-r border-white/10 bg-[#011658] text-white shadow-2xl transition-transform duration-200 lg:static lg:translate-x-0 lg:shadow-none ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{
          width: "17.25rem",
          background: "linear-gradient(180deg, #011145 0%, #011658 45%, #041d66 100%)",
        }}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white p-1 shadow-md ring-2 ring-gold/60">
            <Image src={school.logoUrl} alt="School crest" width={44} height={44} className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              {school.name.split("Sub Campus")[0].trim()}
            </p>
            <p className="truncate text-[11px] font-medium text-gold/90">Sub Campus Shapuk</p>
          </div>
          <button
            type="button"
            className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.18em] text-white/45 uppercase">Main menu</p>
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                  active
                    ? "bg-gradient-to-r from-gold to-amber-300 font-semibold text-navy shadow-[0_6px_18px_-4px_rgba(244,191,16,0.55)]"
                    : "text-white/80 hover:bg-white/10 hover:pl-4 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {active && <ChevronRight className="ml-auto h-4 w-4" />}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-3 py-3">
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
          <p className="mt-2 px-3 text-[10px] leading-relaxed text-white/40">
            {school.name}
          </p>
        </div>
      </aside>

      {open && (
        <div className="no-print fixed inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-line/90 bg-white/85 backdrop-blur-md">
          <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-lg p-2 text-navy transition hover:bg-mist lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-navy sm:text-lg">
                {current?.label ?? "School Management System"}
              </h1>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                {school.name} • {ROLE_BADGE[user.roleCode] ?? user.roleName}
              </p>
            </div>

            <form onSubmit={submitSearch} className="ml-auto hidden max-w-xs flex-1 items-center md:flex">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search student name or roll no..."
                  className="w-full rounded-xl border border-line bg-mist py-2 pr-3 pl-9 text-sm outline-none transition focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/10"
                />
              </div>
            </form>

            <span
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold tracking-wide text-emerald-700 sm:inline-flex"
              title="Working locally with offline-ready mode"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              LOCAL / OFFLINE READY
            </span>

            {user.permissions.includes("activity.view") && (
              <div className="relative ml-auto md:ml-0">
                <button
                  type="button"
                  onClick={() => setBellOpen((v) => !v)}
                  className="relative rounded-xl border border-line p-2 text-navy transition hover:bg-mist"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {activity.length > 0 && (
                    <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-navy">
                      {activity.length}
                    </span>
                  )}
                </button>
                {bellOpen && (
                  <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
                    <p className="border-b border-line px-4 py-3 text-sm font-semibold text-navy">Recent activity</p>
                    <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                      {activity.length === 0 && (
                        <li className="px-4 py-6 text-center text-xs text-slate-500">No recent activity.</li>
                      )}
                      {activity.map((item) => (
                        <li key={item.id} className="px-4 py-2.5">
                          <p className="text-xs font-semibold text-navy">{item.action.replace(/_/g, " ")}</p>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.description}</p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.userName} • {new Date(item.createdAt).toLocaleString("en-GB")}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-white py-1.5 pr-3 pl-1.5 shadow-xs transition hover:border-navy/25 hover:bg-mist"
              >
                <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-navy to-navy-3 text-xs font-bold text-gold shadow-inner">
                  {initials}
                  <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-32 truncate text-xs font-semibold text-navy">{user.fullName}</span>
                  <span className="block text-[10px] text-slate-500">{ROLE_BADGE[user.roleCode] ?? user.roleName}</span>
                </span>
              </button>
              {menuOpen && (
                <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
                  <div className="border-b border-line px-4 py-3">
                    <p className="text-sm font-semibold text-navy">{user.fullName}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                    <p className="mt-1 inline-flex rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-[#7a5c00]">
                      {ROLE_BADGE[user.roleCode] ?? user.roleName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-red-700 transition hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="animate-fade-in-up flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
        <footer className="no-print border-t border-line px-6 py-4 text-center text-[11px] text-slate-400">
          {school.name} • School Management System
        </footer>
      </div>
    </div>
  );
}
