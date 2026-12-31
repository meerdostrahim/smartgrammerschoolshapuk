"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Printer, RefreshCw, Search } from "lucide-react";
import { Button, Card, Input, Select, Spinner, StatusBadge, api, useToast } from "@/components/ui";
import { formatDate, money } from "@/lib/utils";

type FeeRow = {
  id: number;
  studentName: string;
  rollNo: string;
  className: string | null;
  feeMonth: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  paidDate: string | null;
  dueDate: string | null;
  challanNo: string | null;
  createdAt: string;
};

type LedgerEntry = {
  txnId: string;
  date: string;
  studentName: string;
  rollNo: string;
  type: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  method: string;
  reference: string;
  status: string;
};

export default function LedgerPage() {
  const toast = useToast();
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  async function load() {
    setLoading(true);
    try {
      const res = await api<{ items: FeeRow[] }>("/api/fees?pageSize=200");
      setFees(res.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load financial ledger");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entries = useMemo<LedgerEntry[]>(() => {
    const list: LedgerEntry[] = [];
    let running = 0;
    let seq = 1;
    for (const f of fees) {
      running += f.totalAmount;
      list.push({
        txnId: `TXN-${String(seq++).padStart(4, "0")}`,
        date: f.dueDate ?? f.createdAt.slice(0, 10),
        studentName: f.studentName,
        rollNo: f.rollNo,
        type: "Tuition Fee Charge",
        description: `${f.feeMonth} fee billed`,
        debit: f.totalAmount,
        credit: 0,
        balance: running,
        method: "—",
        reference: f.challanNo ?? `FEE-${f.id}`,
        status: f.paymentStatus,
      });
      if (f.paidAmount > 0) {
        running = Math.max(0, running - f.paidAmount);
        list.push({
          txnId: `TXN-${String(seq++).padStart(4, "0")}`,
          date: f.paidDate ?? f.createdAt.slice(0, 10),
          studentName: f.studentName,
          rollNo: f.rollNo,
          type: f.paidAmount >= f.totalAmount ? "Full Payment" : "Partial Payment",
          description: `Payment received for ${f.feeMonth}`,
          debit: 0,
          credit: f.paidAmount,
          balance: running,
          method: "Cash / Local",
          reference: f.challanNo ? `RCP-${f.challanNo.replace("SGSS-", "")}` : `RCP-${f.id}`,
          status: "Paid",
        });
      }
    }
    return list;
  }, [fees]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (typeFilter !== "all" && !e.type.toLowerCase().includes(typeFilter)) return false;
      if (!ql) return true;
      return (
        e.txnId.toLowerCase().includes(ql) ||
        e.studentName.toLowerCase().includes(ql) ||
        e.rollNo.toLowerCase().includes(ql) ||
        e.reference.toLowerCase().includes(ql)
      );
    });
  }, [entries, q, typeFilter]);

  const totals = useMemo(() => {
    const debit = entries.reduce((s, e) => s + e.debit, 0);
    const credit = entries.reduce((s, e) => s + e.credit, 0);
    return { debit, credit, closing: Math.max(0, debit - credit) };
  }, [entries]);

  if (loading) return <Spinner label="Loading financial ledger..." />;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-navy">
            <BookOpen className="h-5 w-5 text-gold" /> Financial Ledger & Daily Reconciliation
          </h2>
          <p className="text-xs text-slate-500">
            Append-only accounting record of every charge, payment, partial receipt, and running balance (PKR)
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button variant="primary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Reconciliation
          </Button>
        </div>
      </div>

      {/* Daily Reconciliation Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-shadow rounded-2xl border border-line bg-white p-4">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Total Fees Charged (Debit)</p>
          <p className="mt-1.5 text-2xl font-bold text-navy">{money(totals.debit)}</p>
        </div>
        <div className="card-shadow rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">Total Payments Received (Credit)</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800">{money(totals.credit)}</p>
        </div>
        <div className="card-shadow rounded-2xl border border-orange-200 bg-orange-50 p-4">
          <p className="text-[11px] font-semibold tracking-wide text-warn uppercase">Closing Outstanding Balance</p>
          <p className="mt-1.5 text-2xl font-bold text-navy">{money(totals.closing)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print card-shadow flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search TXN ID, student, roll no, or reference..."
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="min-w-44">
          <option value="all">All transaction types</option>
          <option value="charge">Fee Charges</option>
          <option value="full">Full Payments</option>
          <option value="partial">Partial Payments</option>
        </Select>
      </div>

      <Card title="Transaction Ledger" subtitle={`${filtered.length} recorded entries`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-[#011658] text-white">
              <tr>
                <th className="px-3 py-2.5 text-left text-[11px] uppercase">TXN ID</th>
                <th className="px-3 py-2.5 text-left text-[11px] uppercase">Date</th>
                <th className="px-3 py-2.5 text-left text-[11px] uppercase">Student</th>
                <th className="px-3 py-2.5 text-left text-[11px] uppercase">Type</th>
                <th className="px-3 py-2.5 text-left text-[11px] uppercase">Reference</th>
                <th className="px-3 py-2.5 text-right text-[11px] uppercase">Debit</th>
                <th className="px-3 py-2.5 text-right text-[11px] uppercase">Credit</th>
                <th className="px-3 py-2.5 text-right text-[11px] uppercase">Balance</th>
                <th className="px-3 py-2.5 text-center text-[11px] uppercase">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((e) => (
                <tr key={e.txnId} className="hover:bg-mist/60">
                  <td className="px-3 py-2 font-mono text-xs font-semibold text-navy">{e.txnId}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{formatDate(e.date)}</td>
                  <td className="px-3 py-2">
                    <p className="font-semibold text-navy">{e.studentName}</p>
                    <p className="text-[11px] text-slate-500">{e.rollNo}</p>
                  </td>
                  <td className="px-3 py-2 text-xs">{e.type}</td>
                  <td className="px-3 py-2 font-mono text-xs">{e.reference}</td>
                  <td className="px-3 py-2 text-right font-medium text-ink">{e.debit > 0 ? money(e.debit) : "—"}</td>
                  <td className="px-3 py-2 text-right font-semibold text-emerald-700">{e.credit > 0 ? money(e.credit) : "—"}</td>
                  <td className="px-3 py-2 text-right font-bold text-navy">{money(e.balance)}</td>
                  <td className="px-3 py-2 text-center"><StatusBadge status={e.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
