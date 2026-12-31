"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Printer, Search, Users } from "lucide-react";
import { Button, Card, Input, Modal, Spinner, api, useToast } from "@/components/ui";
import { money } from "@/lib/utils";

type StudentRow = {
  id: number;
  rollNo: string;
  fullName: string;
  fatherName: string;
  className: string | null;
  sectionName: string | null;
  contactNumber: string | null;
};

type FeeRow = {
  studentId: number;
  totalAmount: number;
  paidAmount: number;
};

type FamilyGroup = {
  familyId: string;
  guardianName: string;
  contact: string;
  students: (StudentRow & { billed: number; paid: number; due: number })[];
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
};

export default function FamiliesPage() {
  const toast = useToast();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [selectedFamily, setSelectedFamily] = useState<FamilyGroup | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      Promise.all([
        api<{ students: StudentRow[] }>("/api/students?all=1"),
        api<{ items: FeeRow[] }>("/api/fees?pageSize=200"),
      ])
        .then(([sRes, fRes]) => {
          setStudents(sRes.students ?? []);
          setFees(fRes.items ?? []);
        })
        .catch((err) => toast.error(err instanceof Error ? err.message : "Unable to load families"))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const families = useMemo<FamilyGroup[]>(() => {
    const map = new Map<string, FamilyGroup>();
    let idx = 1;
    for (const s of students) {
      const key = s.fatherName.trim().toLowerCase();
      const sFees = fees.filter((f) => f.studentId === s.id);
      const billed = sFees.reduce((sum, f) => sum + f.totalAmount, 0);
      const paid = sFees.reduce((sum, f) => sum + f.paidAmount, 0);
      const due = Math.max(0, billed - paid);
      const existing = map.get(key);
      if (existing) {
        existing.students.push({ ...s, billed, paid, due });
        existing.totalBilled += billed;
        existing.totalPaid += paid;
        existing.totalDue += due;
      } else {
        map.set(key, {
          familyId: `FAM-${String(idx++).padStart(3, "0")}`,
          guardianName: s.fatherName,
          contact: s.contactNumber ?? "—",
          students: [{ ...s, billed, paid, due }],
          totalBilled: billed,
          totalPaid: paid,
          totalDue: due,
        });
      }
    }
    return [...map.values()];
  }, [students, fees]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return families;
    return families.filter(
      (f) =>
        f.familyId.toLowerCase().includes(ql) ||
        f.guardianName.toLowerCase().includes(ql) ||
        f.students.some((s) => s.fullName.toLowerCase().includes(ql) || s.rollNo.toLowerCase().includes(ql)),
    );
  }, [families, q]);

  if (loading) return <Spinner label="Loading family accounts..." />;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-navy">
            <Users className="h-5 w-5 text-gold" /> Family Account Management
          </h2>
          <p className="text-xs text-slate-500">
            Linked sibling accounts with combined family balances and individual student ledgers
          </p>
        </div>
      </div>

      <div className="no-print card-shadow rounded-2xl border border-line bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Family ID, guardian name, student name, or roll number..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {filtered.map((fam) => (
          <Card
            key={fam.familyId}
            title={`${fam.familyId} — ${fam.guardianName}`}
            subtitle={`Contact: ${fam.contact} • ${fam.students.length} linked student(s)`}
            actions={
              <Button size="sm" variant="secondary" onClick={() => setSelectedFamily(fam)}>
                <Printer className="h-3.5 w-3.5" /> Family Statement
              </Button>
            }
          >
            <div className="space-y-2">
              {fam.students.map((st) => (
                <div key={st.id} className="flex items-center justify-between rounded-xl border border-line bg-mist/60 px-3 py-2 text-sm">
                  <div>
                    <Link href={`/students/${st.id}`} className="font-semibold text-navy hover:underline">
                      {st.fullName}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {st.rollNo} • {st.className ?? "-"} {st.sectionName ?? ""}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-emerald-700">Paid: {money(st.paid)}</p>
                    <p className={st.due > 0 ? "font-bold text-red-600" : "text-slate-500"}>Due: {money(st.due)}</p>
                  </div>
                </div>
              ))}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
                <span className="font-semibold text-navy">Combined Family Balance:</span>
                <span className={`text-base font-extrabold ${fam.totalDue > 0 ? "text-red-600" : "text-emerald-700"}`}>
                  {money(fam.totalDue)}
                </span>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={!!selectedFamily}
        onClose={() => setSelectedFamily(null)}
        size="lg"
        title="Combined Family Fee Statement"
        subtitle={selectedFamily ? `${selectedFamily.familyId} • Guardian: ${selectedFamily.guardianName}` : ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Statement
            </Button>
            <Button onClick={() => setSelectedFamily(null)}>Close</Button>
          </>
        }
      >
        {selectedFamily && (
          <div className="space-y-4">
            <table className="w-full text-sm">
              <thead className="bg-[#011658] text-white">
                <tr>
                  <th className="px-3 py-2 text-left text-xs uppercase">Roll No</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Student</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Class</th>
                  <th className="px-3 py-2 text-right text-xs uppercase">Billed</th>
                  <th className="px-3 py-2 text-right text-xs uppercase">Paid</th>
                  <th className="px-3 py-2 text-right text-xs uppercase">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {selectedFamily.students.map((st) => (
                  <tr key={st.id}>
                    <td className="px-3 py-2 font-mono text-xs">{st.rollNo}</td>
                    <td className="px-3 py-2 font-semibold text-navy">{st.fullName}</td>
                    <td className="px-3 py-2">{st.className ?? "-"}</td>
                    <td className="px-3 py-2 text-right">{money(st.billed)}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{money(st.paid)}</td>
                    <td className="px-3 py-2 text-right font-bold text-red-600">{money(st.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-2 rounded-xl bg-mist p-3 text-sm sm:grid-cols-3">
              <p><strong>Total Billed:</strong> {money(selectedFamily.totalBilled)}</p>
              <p className="text-emerald-700"><strong>Total Paid:</strong> {money(selectedFamily.totalPaid)}</p>
              <p className="text-red-600"><strong>Family Balance:</strong> {money(selectedFamily.totalDue)}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
