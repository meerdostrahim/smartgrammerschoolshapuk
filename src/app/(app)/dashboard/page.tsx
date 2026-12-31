"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Award,
  Award as AwardIcon,
  CalendarDays,
  CreditCard,
  FilePlus2,
  GraduationCap,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import { Card, EmptyState, Spinner, StatCard, StatusBadge, api, useToast } from "@/components/ui";
import { money } from "@/lib/utils";

type DashboardData = {
  role: string;
  cards: {
    totalStudents: number;
    totalAdmissions: number;
    totalClasses: number;
    feeCollected: number;
    pendingFees: number;
    totalChallans: number;
    totalResults: number;
    activeUsers: number;
    totalTimetables: number;
  };
  charts: {
    monthlyCollection: { month: string; collected: number; pending: number }[];
    statusBreakdown: { status: string; count: number; amount: number }[];
    studentsByClass: { className: string; count: number }[];
    admissionsByMonth: { month: string; count: number }[];
    examPerformance: { examName: string; average: number; count: number; passed: number }[];
  };
  today: { admissions: number; fees: number; results: number };
  recent: {
    students: { id: number; rollNo: string; fullName: string; className: string | null }[];
    admissions: { id: number; reference: string; studentName: string; status: string; className: string | null }[];
    fees: { id: number; feeMonth: string; totalAmount: number; paidAmount: number; paymentStatus: string; studentName: string; rollNo: string }[];
    challans: { id: number; challanNo: string; totalAmount: number; status: string; studentName: string; rollNo: string }[];
    results: { id: number; examName: string; percentage: number; grade: string; status: string; studentName: string; rollNo: string }[];
    activity: { id: number; userName: string; action: string; description: string | null; createdAt: string }[];
  };
};

const PIE_COLORS = ["#50CD0B", "#C46412", "#F4BF10", "#011658", "#8B5CF6"];

export default function DashboardPage() {
  const toast = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [role, setRole] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<DashboardData>("/api/dashboard"),
      api<{ user: { roleCode: string; permissions: string[] } | null }>("/api/auth/me"),
    ])
      .then(([dashboard, me]) => {
        setData(dashboard);
        setRole(me.user?.roleCode ?? dashboard.role);
        setPermissions(me.user?.permissions ?? []);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Unable to load dashboard"))
      .finally(() => setLoading(false));
  }, [toast]);

  if (loading) return <Spinner label="Preparing your dashboard..." />;
  if (!data) return <EmptyState title="Dashboard unavailable" message="Please refresh the page to try again." />;

  const can = (perm: string) => permissions.includes(perm);
  const cards = data.cards;

  const quickActions = [
    can("students.add") && { href: "/students", label: "Register Student", icon: GraduationCap },
    can("admissions.add") && { href: "/admissions", label: "New Admission", icon: FilePlus2 },
    can("fees.add") && { href: "/fees", label: "Add Fee", icon: Wallet },
    can("fees.generate_challan") && { href: "/fees?tab=challans", label: "Generate Challan", icon: Receipt },
    can("results.add") && { href: "/results", label: "Add Result", icon: AwardIcon },
    can("timetable.view") && { href: "/timetable", label: "View Timetable", icon: CalendarDays },
  ].filter(Boolean) as { href: string; label: string; icon: typeof GraduationCap }[];

  return (
    <div className="space-y-6">
      <div
        className="hero-banner relative overflow-hidden rounded-3xl bg-[#011658] p-6 text-white shadow-[0_18px_40px_-14px_rgba(1,22,88,0.45)] sm:p-7"
        style={{
          background:
            "radial-gradient(circle at 92% 18%, rgba(244, 191, 16, 0.28), transparent 42%), radial-gradient(circle at 12% 110%, rgba(11, 42, 122, 0.85), transparent 55%), linear-gradient(125deg, #011145 0%, #011658 55%, #0b2a7a 100%)",
        }}
      >
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-gold/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="hidden h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white p-1.5 shadow-lg ring-2 ring-gold/70 sm:grid">
              <Image
                src="/branding/school-logo.png"
                alt="School crest"
                width={56}
                height={56}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.18em] text-gold uppercase">
                Smart Grammar School • SGST
              </p>
              <h2 className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
                {role === "super_admin"
                  ? "Super Admin Dashboard"
                  : role === "principal"
                    ? "Principal Dashboard"
                    : "Office Dashboard"}
              </h2>
              <p className="mt-0.5 text-xs text-white/75 sm:text-sm">
                {role === "super_admin"
                  ? "Complete institutional overview across every module."
                  : role === "principal"
                    ? "Academic and financial overview with permitted editing."
                    : "Daily office operations at a glance."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action, index) => (
              <Link
                key={action.label}
                href={action.href}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                  index === 0
                    ? "bg-gold text-navy shadow-md hover:brightness-95"
                    : "border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
                }`}
              >
                <action.icon className="h-3.5 w-3.5" />
                {action.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Class Position Holders — WhatsApp-status-style circle avatars (Super Admin & Principal only) */}
      {(role === "super_admin" || role === "principal") && data.recent.results.length > 0 && (
        <div className="card-shadow rounded-2xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-navy">Class Position Holders</h3>
              <p className="text-xs text-slate-500">Top performers across classes (visible to Principal & Super Admin)</p>
            </div>
            <Link href="/results" className="text-xs font-semibold text-navy hover:underline">
              View results
            </Link>
          </div>
          <div className="flex gap-5 overflow-x-auto pb-2">
            {[...data.recent.results]
              .sort((a, b) => Number(b.percentage) - Number(a.percentage))
              .slice(0, 8)
              .map((result, idx) => {
                const initials = result.studentName
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("");
                const ringClass =
                  idx === 0
                    ? "bg-gradient-to-tr from-[#f4bf10] via-amber-400 to-yellow-200"
                    : idx === 1
                      ? "bg-gradient-to-tr from-slate-400 via-slate-300 to-slate-200"
                      : idx === 2
                        ? "bg-gradient-to-tr from-amber-700 via-orange-500 to-amber-300"
                        : "bg-gradient-to-tr from-[#011658] via-blue-600 to-sky-400";
                const rankLabel = idx === 0 ? "1st" : idx === 1 ? "2nd" : idx === 2 ? "3rd" : `${idx + 1}th`;
                return (
                  <Link
                    key={result.id}
                    href={`/results/${result.id}`}
                    className="group flex shrink-0 flex-col items-center text-center"
                  >
                    <div className={`relative rounded-full p-[3px] shadow-md transition-transform group-hover:scale-105 ${ringClass}`}>
                      <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-white bg-[#011658] text-base font-bold text-gold">
                        {initials}
                      </div>
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-white bg-[#011658] px-2 py-0.5 text-[10px] font-bold text-gold shadow-sm">
                        {rankLabel}
                      </span>
                    </div>
                    <p className="mt-3 max-w-20 truncate text-xs font-bold text-navy">{result.studentName}</p>
                    <p className="text-[10px] font-medium text-slate-500">{Number(result.percentage).toFixed(1)}% • {result.grade}</p>
                  </Link>
                );
              })}
          </div>
        </div>
      )}

      {/* summary cards */}
      {role === "recripter" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Registered Students" value={cards.totalStudents} icon={<GraduationCap className="h-5 w-5" />} />
          <StatCard label="Today's Admissions" value={data.today.admissions} icon={<FilePlus2 className="h-5 w-5" />} tone="gold" />
          <StatCard label="Today's Fee Entries" value={data.today.fees} icon={<Wallet className="h-5 w-5" />} tone="green" />
          <StatCard label="Fee Collected" value={money(cards.feeCollected)} icon={<CreditCard className="h-5 w-5" />} tone="green" />
          <StatCard label="Pending Payments" value={money(cards.pendingFees)} icon={<Receipt className="h-5 w-5" />} tone="orange" />
          <StatCard label="Challans Generated" value={cards.totalChallans} icon={<Receipt className="h-5 w-5" />} />
          <StatCard label="Result Entries" value={cards.totalResults} icon={<Award className="h-5 w-5" />} tone="gold" />
          <StatCard label="Today's Results" value={data.today.results} icon={<Award className="h-5 w-5" />} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Students" value={cards.totalStudents} icon={<GraduationCap className="h-5 w-5" />} />
          <StatCard label="Total Admissions" value={cards.totalAdmissions} icon={<FilePlus2 className="h-5 w-5" />} tone="gold" />
          <StatCard label="Total Classes" value={cards.totalClasses} icon={<CalendarDays className="h-5 w-5" />} />
          <StatCard label="Fee Collected" value={money(cards.feeCollected)} icon={<CreditCard className="h-5 w-5" />} tone="green" />
          <StatCard label="Pending Fees" value={money(cards.pendingFees)} icon={<Receipt className="h-5 w-5" />} tone="orange" />
          <StatCard label="Total Challans" value={cards.totalChallans} icon={<Receipt className="h-5 w-5" />} />
          <StatCard label="Total Results" value={cards.totalResults} icon={<Award className="h-5 w-5" />} tone="gold" />
          {role === "super_admin" ? (
            <StatCard label="Active Users" value={cards.activeUsers} icon={<Users className="h-5 w-5" />} />
          ) : (
            <StatCard label="Class Timetables" value={cards.totalTimetables} icon={<CalendarDays className="h-5 w-5" />} />
          )}
        </div>
      )}

      {/* charts */}
      {role !== "recripter" && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Monthly Fee Collection" subtitle="Collected vs outstanding by fee month">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.monthlyCollection}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F2" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} interval={0} angle={-12} height={50} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => money(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="collected" name="Collected" fill="#011658" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pending" name="Outstanding" fill="#F4BF10" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Paid vs Unpaid Fees" subtitle="Fee record status distribution">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.statusBreakdown}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={50}
                    outerRadius={85}
                    paddingAngle={2}
                  >
                    {data.charts.statusBreakdown.map((entry, index) => (
                      <Cell key={entry.status} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Students by Class" subtitle="Distribution across classes">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.studentsByClass}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F2" vertical={false} />
                  <XAxis dataKey="className" tick={{ fontSize: 10 }} interval={0} angle={-25} height={60} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" fill="#061F62" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Examination Performance" subtitle="Average percentage by examination">
            <div className="h-64">
              {data.charts.examPerformance.length === 0 ? (
                <EmptyState title="No results yet" message="Examination performance will appear once results are entered." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.examPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F2" vertical={false} />
                    <XAxis dataKey="examName" tick={{ fontSize: 10 }} interval={0} height={50} angle={-10} />
                    <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                    <Tooltip formatter={(value) => `${value}%`} />
                    <Bar dataKey="average" name="Average %" fill="#C46412" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card title="Monthly Admissions" subtitle="Applications received per month" className="xl:col-span-2">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.charts.admissionsByMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F2" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" name="Admissions" stroke="#011658" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* recents */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="Recently Added Students"
          subtitle="Latest registrations"
          actions={
            <Link href="/students" className="text-xs font-semibold text-navy hover:underline">
              View all
            </Link>
          }
        >
          {data.recent.students.length === 0 ? (
            <EmptyState title="No students yet" message="Register a student to see them listed here." />
          ) : (
            <ul className="divide-y divide-line">
              {data.recent.students.map((student) => (
                <li key={student.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <Link href={`/students/${student.id}`} className="text-sm font-semibold text-navy hover:underline">
                      {student.fullName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {student.rollNo} • {student.className ?? "Unassigned"}
                    </p>
                  </div>
                  <StatusBadge status="Active" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Recent Admissions"
          subtitle="Latest admission applications"
          actions={
            <Link href="/admissions" className="text-xs font-semibold text-navy hover:underline">
              View all
            </Link>
          }
        >
          {data.recent.admissions.length === 0 ? (
            <EmptyState title="No admissions yet" message="Admission applications will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {data.recent.admissions.map((admission) => (
                <li key={admission.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-navy">{admission.studentName}</p>
                    <p className="text-xs text-slate-500">
                      {admission.reference} • {admission.className ?? "-"}
                    </p>
                  </div>
                  <StatusBadge status={admission.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Latest Fee Entries" subtitle="Recently recorded fees">
          {data.recent.fees.length === 0 ? (
            <EmptyState title="No fee records" message="Fee entries will appear here once added." />
          ) : (
            <ul className="divide-y divide-line">
              {data.recent.fees.map((fee) => (
                <li key={fee.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-navy">{fee.studentName}</p>
                    <p className="text-xs text-slate-500">
                      {fee.rollNo} • {fee.feeMonth} • {money(fee.totalAmount)} ({money(fee.paidAmount)} paid)
                    </p>
                  </div>
                  <StatusBadge status={fee.paymentStatus} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent Challans" subtitle="Latest generated challans">
          {data.recent.challans.length === 0 ? (
            <EmptyState title="No challans" message="Generated challans will be listed here." />
          ) : (
            <ul className="divide-y divide-line">
              {data.recent.challans.map((challan) => (
                <li key={challan.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-navy">{challan.challanNo}</p>
                    <p className="text-xs text-slate-500">
                      {challan.studentName} • {challan.rollNo} • {money(challan.totalAmount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={challan.status} />
                    <a
                      href={`/api/challans/${challan.id}/pdf`}
                      className="text-xs font-semibold text-navy hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      PDF
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent Results" subtitle="Latest examination results" className="xl:col-span-2">
          {data.recent.results.length === 0 ? (
            <EmptyState title="No results yet" message="Results entered by the office will appear here." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.recent.results.map((result) => (
                <Link
                  key={result.id}
                  href={`/results/${result.id}`}
                  className="rounded-xl border border-line p-3 transition hover:border-navy/30 hover:bg-mist"
                >
                  <p className="text-sm font-semibold text-navy">{result.studentName}</p>
                  <p className="text-xs text-slate-500">
                    {result.rollNo} • {result.examName}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-navy">
                    {Number(result.percentage).toFixed(1)}% • Grade {result.grade}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {role === "super_admin" && data.recent.activity.length > 0 && (
          <Card title="Recent User Activity" subtitle="Latest administrative actions" className="xl:col-span-2">
            <ul className="space-y-3">
              {data.recent.activity.map((item) => (
                <li key={item.id} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mist text-navy">
                    <Activity className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy">{item.action.replace(/_/g, " ")}</p>
                    <p className="text-xs text-slate-500">{item.description}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.userName} • {new Date(item.createdAt).toLocaleString("en-GB")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
