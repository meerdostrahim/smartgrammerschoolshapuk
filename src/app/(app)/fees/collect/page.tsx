"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Printer,
  Receipt,
  Search,
  User,
  Wallet,
} from "lucide-react";
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Spinner,
  StatusBadge,
  api,
  useToast,
} from "@/components/ui";
import { formatDate, money } from "@/lib/utils";

type StudentItem = {
  id: number;
  rollNo: string;
  fullName: string;
  fatherName: string;
  classId: number;
  sectionId: number | null;
  className: string | null;
  sectionName: string | null;
  contactNumber: string | null;
  photoUrl: string | null;
};

type FeeRow = {
  id: number;
  studentId: number;
  feeMonth: string;
  tuitionFee: number;
  admissionFee: number;
  examinationFee: number;
  otherCharges: number;
  totalAmount: number;
  paidAmount: number;
  dueDate: string | null;
  paidDate: string | null;
  paymentStatus: string;
  effectiveStatus: string;
  challanId: number | null;
  challanNo: string | null;
};

type ChallanPreview = {
  challanNo: string;
  issueDate: string;
  dueDate: string;
  student: StudentItem;
  months: string[];
  monthlyFee: number;
  subtotal: number;
  previousBalance: number;
  discount: number;
  discountReason: string;
  lateFee: number;
  lateFeeReason: string;
  totalPayable: number;
  feeId: number | null;
  challanId: number | null;
};

type ReceiptPreview = {
  receiptNo: string;
  challanNo: string;
  student: StudentItem;
  months: string[];
  amountPayable: number;
  amountReceived: number;
  remainingBalance: number;
  paymentDate: string;
  paymentMethod: string;
  remarks: string;
  status: string;
};

const MONTHS_2027 = [
  "January 2027",
  "February 2027",
  "March 2027",
  "April 2027",
  "May 2027",
  "June 2027",
  "July 2027",
  "August 2027",
  "September 2027",
  "October 2027",
  "November 2027",
  "December 2027",
];

function defaultMonthlyFee(className: string | null): number {
  if (!className) return 2500;
  if (className.includes("10") || className.includes("9")) return 4500;
  if (className.includes("8")) return 4000;
  if (className.includes("5")) return 3500;
  if (className.includes("2") || className.includes("1")) return 3000;
  return 2500;
}

export default function CollectFeePage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [allFees, setAllFees] = useState<FeeRow[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<StudentItem | null>(null);

  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [paymentMode, setPaymentMode] = useState<"months" | "custom" | "all_outstanding">("months");
  const [customAmount, setCustomAmount] = useState("");
  const [isAdvancePayment, setIsAdvancePayment] = useState(false);
  const [advanceCreditMap, setAdvanceCreditMap] = useState<Record<number, number>>({});
  const [monthlyFeeInput, setMonthlyFeeInput] = useState(2500);
  const [discount, setDiscount] = useState(0);
  const [discountReason, setDiscountReason] = useState("");
  const [lateFee, setLateFee] = useState(0);
  const [lateFeeReason, setLateFeeReason] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 10);
  });

  const [generating, setGenerating] = useState(false);
  const [challanPreview, setChallanPreview] = useState<ChallanPreview | null>(null);
  const [editingChallan, setEditingChallan] = useState(false);
  const [payModal, setPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState("Cash");
  const [payRemarks, setPayRemarks] = useState("");
  const [recording, setRecording] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPreview | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [userRole, setUserRole] = useState<string>("");
  const [statementRequested, setStatementRequested] = useState<Record<number, boolean>>({});
  const [classFeeMap, setClassFeeMap] = useState<Record<number, number>>({});

  async function loadAll() {
    setLoading(true);
    try {
      const [stRes, feeRes, meRes, metaRes] = await Promise.all([
        api<{ students: StudentItem[] }>("/api/students?all=1"),
        api<{ items: FeeRow[] }>("/api/fees?pageSize=200"),
        api<{ user: { roleCode: string } | null }>("/api/auth/me"),
        api<{ classes: { id: number; monthlyFee?: number }[] }>("/api/meta"),
      ]);
      setStudents(stRes.students ?? []);
      setAllFees(feeRes.items ?? []);
      setUserRole(meRes.user?.roleCode ?? "");
      const map: Record<number, number> = {};
      for (const c of metaRes.classes ?? []) {
        if (typeof c.monthlyFee === "number") map[c.id] = c.monthlyFee;
      }
      setClassFeeMap(map);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load fee data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.rollNo.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.fatherName.toLowerCase().includes(q) ||
        (s.className ?? "").toLowerCase().includes(q) ||
        (s.sectionName ?? "").toLowerCase().includes(q) ||
        (s.contactNumber ?? "").toLowerCase().includes(q),
    );
  }, [students, search]);

  const studentFees = useMemo(
    () => (selected ? allFees.filter((f) => f.studentId === selected.id) : []),
    [allFees, selected],
  );

  const summary = useMemo(() => {
    const totalBilled = studentFees.reduce((s, f) => s + f.totalAmount, 0);
    const totalPaid = studentFees.reduce((s, f) => s + f.paidAmount, 0);
    const previousBalance = Math.max(0, totalBilled - totalPaid);
    const lastPaid = studentFees
      .filter((f) => f.paidDate)
      .map((f) => f.paidDate!)
      .sort()
      .pop();
    return { totalBilled, totalPaid, previousBalance, lastPaid: lastPaid ?? null };
  }, [studentFees]);

  function selectStudent(student: StudentItem) {
    setSelected(student);
    setMonthlyFeeInput(classFeeMap[student.classId] ?? defaultMonthlyFee(student.className));
    setSelectedMonths([]);
    setDiscount(0);
    setDiscountReason("");
    setLateFee(0);
    setLateFeeReason("");
    setChallanPreview(null);
    setReceipt(null);
  }

  function isMonthPaid(month: string): boolean {
    const monthIdx = MONTHS_2027.indexOf(month);
    return studentFees.some((f) => {
      if (f.paidAmount < f.totalAmount || f.totalAmount <= 0) return false;
      if (f.feeMonth === month || f.feeMonth.includes(month)) return true;
      const rangeMatch = f.feeMonth.match(/^(.+?)\s+[–-]\s+(.+?)\s*\(\d+\s*mo\)$/);
      if (rangeMatch && monthIdx !== -1) {
        const startIdx = MONTHS_2027.indexOf(rangeMatch[1]!.trim());
        const endIdx = MONTHS_2027.indexOf(rangeMatch[2]!.trim());
        if (startIdx !== -1 && endIdx !== -1 && monthIdx >= startIdx && monthIdx <= endIdx) {
          return true;
        }
      }
      return false;
    });
  }

  function handleStatementClick() {
    if (!selected) return;
    if (userRole === "super_admin" || userRole === "principal") {
      setStatementOpen(true);
      return;
    }
    setStatementRequested((prev) => ({ ...prev, [selected.id]: true }));
    toast.success(
      `E-Statement request for ${selected.fullName} (${selected.rollNo}) has been sent to the Principal / Super Admin for approval.`,
    );
  }

  function toggleMonth(month: string) {
    if (isMonthPaid(month)) return;
    setSelectedMonths((prev) =>
      prev.includes(month) ? prev.filter((m) => m !== month) : [...prev, month],
    );
  }

  const subtotal =
    paymentMode === "custom"
      ? Math.max(0, Number(customAmount) || 0)
      : paymentMode === "all_outstanding"
        ? summary.previousBalance
        : selectedMonths.length * monthlyFeeInput;
  const totalPayable =
    paymentMode === "custom"
      ? Math.max(0, subtotal - discount + lateFee)
      : paymentMode === "all_outstanding"
        ? Math.max(0, summary.previousBalance - discount + lateFee)
        : Math.max(0, subtotal + summary.previousBalance - discount + lateFee);
  const advanceExcess =
    paymentMode === "custom" && isAdvancePayment
      ? Math.max(0, subtotal - summary.previousBalance)
      : 0;
  const challanTypeLabel =
    paymentMode === "custom"
      ? isAdvancePayment && advanceExcess > 0
        ? "Advance Payment Challan"
        : "Custom Amount Challan"
      : paymentMode === "all_outstanding"
        ? "Outstanding Balance Challan"
        : selectedMonths.length > 1
          ? "Multiple-Month Challan"
          : "Monthly Fee Challan";

  const allocationPreview = useMemo(() => {
    if (!selected) return [];
    let remainingToAllocate =
      paymentMode === "custom"
        ? Math.max(0, Number(customAmount) || 0)
        : paymentMode === "all_outstanding"
          ? summary.previousBalance
          : subtotal;
    const unpaidRows = studentFees.filter((f) => f.paidAmount < f.totalAmount);
    return unpaidRows.map((row) => {
      const owed = Math.max(0, row.totalAmount - row.paidAmount);
      const allocated = Math.min(owed, remainingToAllocate);
      remainingToAllocate = Math.max(0, remainingToAllocate - allocated);
      const remaining = Math.max(0, owed - allocated);
      const status = remaining === 0 ? "Paid" : allocated > 0 ? "Partial" : "Unpaid";
      return {
        id: row.id,
        feeMonth: row.feeMonth,
        monthlyFee: row.totalAmount,
        allocated,
        remaining,
        status,
      };
    });
  }, [selected, studentFees, paymentMode, customAmount, summary.previousBalance, subtotal]);

  async function handleGenerateChallan() {
    if (!selected) return;
    if (selectedMonths.length === 0 && summary.previousBalance <= 0) {
      toast.error("Select at least one unpaid month to generate a challan.");
      return;
    }
    setGenerating(true);
    try {
      const label =
        selectedMonths.length === 1
          ? selectedMonths[0]!
          : selectedMonths.length > 1
            ? `${selectedMonths[0]} – ${selectedMonths[selectedMonths.length - 1]} (${selectedMonths.length} mo)`
            : "Outstanding Balance";

      const feeRes = await api<{ fee: { id: number } }>("/api/fees", {
        json: {
          studentId: selected.id,
          feeMonth: label,
          tuitionFee: subtotal,
          admissionFee: 0,
          examinationFee: 0,
          otherCharges: lateFee,
          otherChargesLabel: lateFee > 0 ? lateFeeReason || "Late Fee" : undefined,
          paidAmount: 0,
          dueDate,
          remarks: discount > 0 ? `Discount Rs ${discount}${discountReason ? ` (${discountReason})` : ""}` : undefined,
        },
      });
      const chRes = await api<{ challan: { id: number; challanNo: string } }>("/api/challans", {
        json: {
          feeId: feeRes.fee.id,
          issueDate: new Date().toISOString().slice(0, 10),
          dueDate,
        },
      });
      const preview: ChallanPreview = {
        challanNo: chRes.challan.challanNo,
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate,
        student: selected,
        months: selectedMonths.length ? selectedMonths : ["Previous Balance"],
        monthlyFee: monthlyFeeInput,
        subtotal,
        previousBalance: summary.previousBalance,
        discount,
        discountReason,
        lateFee,
        lateFeeReason,
        totalPayable,
        feeId: feeRes.fee.id,
        challanId: chRes.challan.id,
      };
      setChallanPreview(preview);
      setPayAmount(String(totalPayable));
      toast.success(`Challan ${chRes.challan.challanNo} generated. Payment has NOT been marked paid yet.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to generate challan");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRecordPayment() {
    if (!challanPreview || !challanPreview.feeId) return;
    const received = Number(payAmount);
    if (!Number.isFinite(received) || received < 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }
    setRecording(true);
    try {
      await api(`/api/fees/${challanPreview.feeId}`, {
        method: "PATCH",
        json: {
          paidAmount: received,
          paidDate: payDate,
          remarks: `${payMethod}${payRemarks ? ` • ${payRemarks}` : ""}`,
        },
      });
      const remaining = Math.max(0, challanPreview.totalPayable - received);
      const status = received >= challanPreview.totalPayable ? "Paid" : received > 0 ? "Partial" : "Unpaid";
      setReceipt({
        receiptNo: `RCP-${challanPreview.challanNo.replace("SGSS-", "")}`,
        challanNo: challanPreview.challanNo,
        student: challanPreview.student,
        months: challanPreview.months,
        amountPayable: challanPreview.totalPayable,
        amountReceived: received,
        remainingBalance: remaining,
        paymentDate: payDate,
        paymentMethod: payMethod,
        remarks: payRemarks,
        status,
      });
      setPayModal(false);
      setSelectedMonths([]);
      if (selected && advanceExcess > 0) {
        setAdvanceCreditMap((prev) => ({ ...prev, [selected.id]: (prev[selected.id] ?? 0) + advanceExcess }));
      }
      toast.success(`Payment of ${money(received)} recorded (${status}). Paid months are now auto-disabled.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to record payment");
    } finally {
      setRecording(false);
    }
  }

  if (loading) return <Spinner label="Loading student fee collection system..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/fees" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Fees & Challans
          </Link>
          <h2 className="mt-1 text-xl font-bold text-navy">Smart Student Fee Collection</h2>
          <p className="text-xs text-slate-500">
            Search student &rarr; Select months &rarr; Auto-calculate &rarr; Generate challan &rarr; Record payment &rarr; Print offline
          </p>
        </div>
        {selected && (
          <Button
            variant={statementRequested[selected.id] ? "primary" : "secondary"}
            onClick={handleStatementClick}
          >
            <FileText className="h-4 w-4" />
            {userRole === "super_admin" || userRole === "principal"
              ? "Generate Complete Fee Statement"
              : statementRequested[selected.id]
                ? "E-Statement Requested (Pending Approval)"
                : "Request Complete E-Statement"}
          </Button>
        )}
      </div>

      {/* Step 1: Student Search */}
      <div className="no-print">
      <Card
        title="1. Search & Select Student"
        subtitle="Search by roll number (SGSPK-001), name, father name, class, section, or contact number"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Type roll number, student name, father name, class, or contact..."
            className="w-full rounded-xl border border-line bg-mist py-3 pr-4 pl-10 text-sm outline-none focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/15"
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStudents.map((st) => {
            const stFees = allFees.filter((f) => f.studentId === st.id);
            const balance = Math.max(
              0,
              stFees.reduce((sum, f) => sum + (f.totalAmount - f.paidAmount), 0),
            );
            const isSel = selected?.id === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => selectStudent(st)}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  isSel
                    ? "border-navy bg-gold-soft/35 ring-2 ring-navy/20"
                    : "border-line bg-white hover:border-navy/35 hover:bg-mist"
                }`}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy/10 text-navy">
                  <User className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-navy">{st.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {st.rollNo} • {st.fatherName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {st.className ?? "-"} {st.sectionName ? `(${st.sectionName})` : ""}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-navy">Fee: {money(defaultMonthlyFee(st.className))}/mo</span>
                    <span className={balance > 0 ? "text-red-600" : "text-emerald-700"}>
                      Due: {money(balance)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>
      </div>

      {/* Step 2–5: Selected Student Workspace */}
      {selected && (
        <>
          <div className="no-print">
          <Card title="2. Student Fee Summary" subtitle={`${selected.fullName} (${selected.rollNo})`}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl bg-mist p-3.5">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Class & Section</p>
                <p className="mt-1 text-base font-bold text-navy">
                  {selected.className ?? "-"} {selected.sectionName ?? ""}
                </p>
              </div>
              <div className="rounded-xl bg-mist p-3.5">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Monthly Tuition</p>
                <p className="mt-1 text-base font-bold text-navy">{money(monthlyFeeInput)}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3.5">
                <p className="text-[11px] font-semibold text-emerald-700 uppercase">Total Paid</p>
                <p className="mt-1 text-base font-bold text-emerald-800">{money(summary.totalPaid)}</p>
              </div>
              <div className="rounded-xl bg-red-50 p-3.5">
                <p className="text-[11px] font-semibold text-red-700 uppercase">Outstanding Due</p>
                <p className="mt-1 text-base font-bold text-red-700">{money(summary.previousBalance)}</p>
              </div>
              <div className="rounded-xl bg-gold-soft/60 p-3.5">
                <p className="text-[11px] font-semibold text-[#7a5c00] uppercase">Last Payment</p>
                <p className="mt-1 text-base font-bold text-navy">
                  {summary.lastPaid ? formatDate(summary.lastPaid) : "None yet"}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3.5 sm:col-span-2 lg:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-navy">
                    Advance Credit Available: <strong className="text-blue-700">{money(advanceCreditMap[selected.id] ?? 0)}</strong>
                  </span>
                  <span className="text-slate-500">
                    Total Annual Fee: <strong>{money(summary.totalBilled)}</strong> • Partial Records: <strong>{studentFees.filter((f) => f.paidAmount > 0 && f.paidAmount < f.totalAmount).length}</strong>
                  </span>
                </div>
              </div>
            </div>
          </Card>
          </div>

          <div className="no-print grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
            {/* Step 3: Payment Mode & Month Selector */}
            <Card
              title="3. Select Payment Mode & Months"
              subtitle="Choose Pay Selected Months, Custom Amount, or Pay All Outstanding"
              actions={
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={paymentMode === "months" ? "primary" : "secondary"}
                    onClick={() => setPaymentMode("months")}
                  >
                    Selected Months
                  </Button>
                  <Button
                    size="sm"
                    variant={paymentMode === "custom" ? "primary" : "secondary"}
                    onClick={() => {
                      setPaymentMode("custom");
                      if (!customAmount) setCustomAmount(String(summary.previousBalance > 0 ? Math.min(1500, summary.previousBalance) : monthlyFeeInput));
                    }}
                  >
                    Custom Amount
                  </Button>
                  <Button
                    size="sm"
                    variant={paymentMode === "all_outstanding" ? "primary" : "secondary"}
                    onClick={() => setPaymentMode("all_outstanding")}
                  >
                    Pay All Due
                  </Button>
                </div>
              }
            >
              {paymentMode === "custom" && (
                <div className="mb-5 space-y-3 rounded-2xl border border-gold/60 bg-gold-soft/25 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Custom Amount Received (Rs)" required>
                      <Input
                        type="number"
                        min={1}
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        placeholder="e.g. 1500"
                      />
                    </Field>
                    <div className="flex items-end pb-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-navy">
                        <input
                          type="checkbox"
                          checked={isAdvancePayment}
                          onChange={(e) => setIsAdvancePayment(e.target.checked)}
                          className="h-4 w-4 accent-[#011658]"
                        />
                        Advance Fee Payment (store excess as credit)
                      </label>
                    </div>
                  </div>
                  {advanceExcess > 0 && (
                    <p className="text-xs font-semibold text-blue-700">
                      Excess amount of {money(advanceExcess)} will be saved as student advance credit.
                    </p>
                  )}
                  {allocationPreview.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-line bg-white">
                      <table className="w-full text-xs">
                        <thead className="bg-mist text-navy">
                          <tr>
                            <th className="px-3 py-2 text-left uppercase">Month</th>
                            <th className="px-3 py-2 text-left uppercase">Fee</th>
                            <th className="px-3 py-2 text-left uppercase">Allocated</th>
                            <th className="px-3 py-2 text-left uppercase">Remaining</th>
                            <th className="px-3 py-2 text-left uppercase">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {allocationPreview.map((row) => (
                            <tr key={row.id}>
                              <td className="px-3 py-1.5 font-medium text-navy">{row.feeMonth}</td>
                              <td className="px-3 py-1.5">{money(row.monthlyFee)}</td>
                              <td className="px-3 py-1.5 font-semibold text-emerald-700">{money(row.allocated)}</td>
                              <td className="px-3 py-1.5 font-semibold text-red-600">{money(row.remaining)}</td>
                              <td className="px-3 py-1.5"><StatusBadge status={row.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">
                  Monthly Selector (already-paid months are locked)
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPaymentMode("months");
                      setSelectedMonths(MONTHS_2027.filter((m) => !isMonthPaid(m)));
                    }}
                  >
                    Select All Unpaid
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedMonths([])}>
                    Clear
                  </Button>
                </div>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {MONTHS_2027.map((month) => {
                  const paid = isMonthPaid(month);
                  const checked = selectedMonths.includes(month);
                  return (
                    <label
                      key={month}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${
                        paid
                          ? "cursor-not-allowed border-emerald-200 bg-emerald-50 text-emerald-800"
                          : checked
                            ? "border-navy bg-navy text-white shadow-sm"
                            : "border-line bg-white text-ink hover:border-navy/40 hover:bg-mist"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={paid}
                          checked={paid || checked}
                          onChange={() => toggleMonth(month)}
                          className="h-4 w-4 accent-[#f4bf10]"
                        />
                        <span className="text-xs font-semibold">{month.replace(" 2027", "")}</span>
                      </span>
                      <span className={`text-[10px] font-bold ${paid ? "text-emerald-700" : checked ? "text-gold" : "text-slate-400"}`}>
                        {paid ? "PAID" : money(monthlyFeeInput)}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <Field label="Monthly Fee (Rs)">
                  <Input
                    type="number"
                    min={0}
                    value={monthlyFeeInput}
                    onChange={(e) => setMonthlyFeeInput(Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="Discount (Rs)">
                  <Input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="Late Fee (Rs)">
                  <Input
                    type="number"
                    min={0}
                    value={lateFee}
                    onChange={(e) => setLateFee(Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="Discount Reason">
                  <Input
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    placeholder="Optional reason"
                  />
                </Field>
                <Field label="Late Fee Reason">
                  <Input
                    value={lateFeeReason}
                    onChange={(e) => setLateFeeReason(e.target.value)}
                    placeholder="Optional reason"
                  />
                </Field>
                <Field label="Due Date">
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </Field>
              </div>
            </Card>

            {/* Step 4: Live Calculation */}
            <Card title="4. Automatic Fee Calculation" subtitle={`${challanTypeLabel} • Updates live`}>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Selected Months</span>
                  <span className="font-semibold text-navy">{selectedMonths.length} month(s)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal ({selectedMonths.length} × {money(monthlyFeeInput)})</span>
                  <span className="font-semibold text-ink">{money(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Previous Outstanding Balance</span>
                  <span className="font-semibold text-red-600">{money(summary.previousBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Discount</span>
                  <span className="font-semibold text-emerald-700">- {money(discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Late Fee</span>
                  <span className="font-semibold text-orange-600">+ {money(lateFee)}</span>
                </div>
                <div className="my-2 border-t border-line pt-3 flex items-center justify-between text-base">
                  <span className="font-bold text-navy">Total Payable</span>
                  <span className="text-2xl font-extrabold text-navy">{money(totalPayable)}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                <Button variant="gold" onClick={handleGenerateChallan} loading={generating}>
                  <Receipt className="h-4 w-4" /> Generate Fee Challan
                </Button>
                {challanPreview && (
                  <Button variant="primary" onClick={() => setPayModal(true)}>
                    <Wallet className="h-4 w-4" /> Record Payment ({challanPreview.challanNo})
                  </Button>
                )}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Note: Generating a challan does <strong>not</strong> mark the fee as paid. Record the payment only after receiving cash or bank transfer.
              </p>
            </Card>
          </div>

          {/* Printable Challan Preview */}
          {challanPreview && (
            <div className="print-area card-shadow overflow-hidden rounded-2xl border-2 border-navy bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#011658] px-6 py-4 text-white">
                <div className="flex items-center gap-3">
                  <div className="grid h-14 w-14 place-items-center rounded-xl bg-white p-1">
                    <Image src="/branding/school-logo.png" alt="School logo" width={48} height={48} className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-[0.18em] text-gold uppercase">{challanTypeLabel}</p>
                    <h3 className="text-lg font-bold">Smart Grammar School Sub Campus Shapuk</h3>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-white/75">Challan Ref</p>
                  <p className="text-xl font-extrabold text-gold">{challanPreview.challanNo}</p>
                </div>
              </div>
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                <div className="space-y-1 text-sm">
                  <p><strong>Student:</strong> {challanPreview.student.fullName}</p>
                  <p><strong>Father Name:</strong> {challanPreview.student.fatherName}</p>
                  <p><strong>Roll No:</strong> {challanPreview.student.rollNo}</p>
                  <p><strong>Class:</strong> {challanPreview.student.className} {challanPreview.student.sectionName ?? ""}</p>
                </div>
                <div className="space-y-1 text-sm sm:text-right">
                  <p><strong>Issue Date:</strong> {formatDate(challanPreview.issueDate)}</p>
                  <p><strong>Due Date:</strong> {formatDate(challanPreview.dueDate)}</p>
                  <p><strong>Months:</strong> {challanPreview.months.join(", ")}</p>
                </div>
              </div>
              <div className="border-t border-line px-6 py-4 text-sm">
                {editingChallan ? (
                  <div className="no-print mb-4 grid gap-3 rounded-xl border border-gold/50 bg-gold-soft/30 p-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Due Date">
                      <Input
                        type="date"
                        value={challanPreview.dueDate}
                        onChange={(e) => setChallanPreview({ ...challanPreview, dueDate: e.target.value })}
                      />
                    </Field>
                    <Field label="Months / Description">
                      <Input
                        value={challanPreview.months.join(", ")}
                        onChange={(e) =>
                          setChallanPreview({
                            ...challanPreview,
                            months: e.target.value.split(",").map((m) => m.trim()).filter(Boolean),
                          })
                        }
                      />
                    </Field>
                    <Field label="Subtotal (Rs)">
                      <Input
                        type="number"
                        min={0}
                        value={challanPreview.subtotal}
                        onChange={(e) => {
                          const subtotal = Number(e.target.value) || 0;
                          setChallanPreview({
                            ...challanPreview,
                            subtotal,
                            totalPayable: Math.max(0, subtotal + challanPreview.previousBalance - challanPreview.discount + challanPreview.lateFee),
                          });
                        }}
                      />
                    </Field>
                    <Field label="Previous Balance (Rs)">
                      <Input
                        type="number"
                        min={0}
                        value={challanPreview.previousBalance}
                        onChange={(e) => {
                          const previousBalance = Number(e.target.value) || 0;
                          setChallanPreview({
                            ...challanPreview,
                            previousBalance,
                            totalPayable: Math.max(0, challanPreview.subtotal + previousBalance - challanPreview.discount + challanPreview.lateFee),
                          });
                        }}
                      />
                    </Field>
                    <Field label="Discount (Rs)">
                      <Input
                        type="number"
                        min={0}
                        value={challanPreview.discount}
                        onChange={(e) => {
                          const discount = Number(e.target.value) || 0;
                          setChallanPreview({
                            ...challanPreview,
                            discount,
                            totalPayable: Math.max(0, challanPreview.subtotal + challanPreview.previousBalance - discount + challanPreview.lateFee),
                          });
                        }}
                      />
                    </Field>
                    <Field label="Late Fee (Rs)">
                      <Input
                        type="number"
                        min={0}
                        value={challanPreview.lateFee}
                        onChange={(e) => {
                          const lateFee = Number(e.target.value) || 0;
                          setChallanPreview({
                            ...challanPreview,
                            lateFee,
                            totalPayable: Math.max(0, challanPreview.subtotal + challanPreview.previousBalance - challanPreview.discount + lateFee),
                          });
                        }}
                      />
                    </Field>
                    <Field label="Discount Reason">
                      <Input
                        value={challanPreview.discountReason}
                        onChange={(e) => setChallanPreview({ ...challanPreview, discountReason: e.target.value })}
                      />
                    </Field>
                    <Field label="Late Fee Reason">
                      <Input
                        value={challanPreview.lateFeeReason}
                        onChange={(e) => setChallanPreview({ ...challanPreview, lateFeeReason: e.target.value })}
                      />
                    </Field>
                  </div>
                ) : null}
                <div className="flex justify-between py-1"><span>Subtotal</span><span>{money(challanPreview.subtotal)}</span></div>
                <div className="flex justify-between py-1"><span>Previous Balance</span><span>{money(challanPreview.previousBalance)}</span></div>
                <div className="flex justify-between py-1"><span>Discount {challanPreview.discountReason ? `(${challanPreview.discountReason})` : ""}</span><span>- {money(challanPreview.discount)}</span></div>
                <div className="flex justify-between py-1"><span>Late Fee {challanPreview.lateFeeReason ? `(${challanPreview.lateFeeReason})` : ""}</span><span>+ {money(challanPreview.lateFee)}</span></div>
                <div className="mt-2 flex justify-between border-t-2 border-navy pt-2 text-lg font-extrabold text-navy">
                  <span>Total Payable</span>
                  <span>{money(challanPreview.totalPayable)}</span>
                </div>
              </div>
              <div className="no-print flex flex-wrap justify-end gap-2 border-t border-line bg-mist px-6 py-3">
                <Button variant="secondary" onClick={() => setEditingChallan((v) => !v)}>
                  {editingChallan ? "Done Editing" : "Customize Challan"}
                </Button>
                <Button variant="secondary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print Challan
                </Button>
                {challanPreview.challanId && (
                  <a
                    href={`/api/challans/${challanPreview.challanId}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-mist"
                  >
                    Download PDF
                  </a>
                )}
                <Button variant="primary" onClick={() => setPayModal(true)}>
                  <Wallet className="h-4 w-4" /> Record Payment
                </Button>
              </div>
            </div>
          )}

          {/* Payment History Table */}
          <div className="no-print">
          <Card title="Student Fee History" subtitle="Permanent record of every monthly fee & challan">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-[#011658] text-white">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Month</th>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Fee</th>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Paid</th>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Balance</th>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Challan</th>
                    <th className="px-4 py-2.5 text-left text-xs uppercase">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {studentFees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                        No fee records yet for this student.
                      </td>
                    </tr>
                  ) : (
                    studentFees.map((f) => (
                      <tr key={f.id}>
                        <td className="px-4 py-2.5 font-medium text-navy">{f.feeMonth}</td>
                        <td className="px-4 py-2.5">{money(f.totalAmount)}</td>
                        <td className="px-4 py-2.5 text-emerald-700">{money(f.paidAmount)}</td>
                        <td className="px-4 py-2.5 font-semibold text-red-600">
                          {money(Math.max(0, f.totalAmount - f.paidAmount))}
                        </td>
                        <td className="px-4 py-2.5">{f.challanNo ?? "—"}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={f.effectiveStatus || f.paymentStatus} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          </div>
        </>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={payModal}
        onClose={() => setPayModal(false)}
        title="Record Fee Payment"
        subtitle={challanPreview ? `Challan ${challanPreview.challanNo} • ${challanPreview.student.fullName}` : ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayModal(false)}>Cancel</Button>
            <Button variant="gold" onClick={handleRecordPayment} loading={recording}>
              <CheckCircle2 className="h-4 w-4" /> Confirm & Generate Receipt
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount Payable">
            <Input value={challanPreview ? money(challanPreview.totalPayable) : ""} disabled />
          </Field>
          <Field label="Amount Received (Rs)" required>
            <Input type="number" min={0} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </Field>
          <Field label="Payment Date">
            <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </Field>
          <Field label="Payment Method">
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="Cash">Cash</option>
              <option value="Bank transfer">Bank transfer</option>
              <option value="Other">Other</option>
            </Select>
          </Field>
          <Field label="Remarks" className="sm:col-span-2">
            <Input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional note" />
          </Field>
        </div>
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title="Official Payment Receipt"
        subtitle={receipt?.receiptNo}
        footer={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Receipt
            </Button>
            <Button onClick={() => setReceipt(null)}>Done</Button>
          </>
        }
      >
        {receipt && (
          <div className="space-y-2 text-sm">
            <p><strong>Receipt No:</strong> {receipt.receiptNo}</p>
            <p><strong>Challan No:</strong> {receipt.challanNo}</p>
            <p><strong>Student:</strong> {receipt.student.fullName} ({receipt.student.rollNo})</p>
            <p><strong>Months:</strong> {receipt.months.join(", ")}</p>
            <p><strong>Payment Date:</strong> {formatDate(receipt.paymentDate)}</p>
            <p><strong>Method:</strong> {receipt.paymentMethod}</p>
            <div className="my-2 border-t border-line pt-2">
              <p><strong>Amount Payable:</strong> {money(receipt.amountPayable)}</p>
              <p className="text-emerald-700"><strong>Amount Received:</strong> {money(receipt.amountReceived)}</p>
              <p className="text-red-600"><strong>Remaining Balance:</strong> {money(receipt.remainingBalance)}</p>
              <p className="mt-2"><strong>Status:</strong> <StatusBadge status={receipt.status} /></p>
            </div>
          </div>
        )}
      </Modal>

      {/* Complete Annual Fee Statement Modal */}
      <Modal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        size="lg"
        title="Complete Annual Fee Statement"
        subtitle={selected ? `${selected.fullName} (${selected.rollNo}) • ${selected.className ?? ""}` : ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Complete Statement
            </Button>
            <Button onClick={() => setStatementOpen(false)}>Close</Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 border-b border-line pb-3">
              <Image src="/branding/school-logo.png" alt="School crest" width={48} height={48} className="h-12 w-12 object-contain" />
              <div>
                <h4 className="font-bold text-navy">Smart Grammar School Sub Campus Shapuk</h4>
                <p className="text-xs text-slate-500">
                  {selected.fullName} • Father: {selected.fatherName} • Roll No: {selected.rollNo}
                </p>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-mist text-navy">
                <tr>
                  <th className="px-3 py-2 text-left text-xs uppercase">Month</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Fee</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Paid</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Balance</th>
                  <th className="px-3 py-2 text-left text-xs uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {studentFees.map((f) => (
                  <tr key={f.id}>
                    <td className="px-3 py-2 font-medium">{f.feeMonth}</td>
                    <td className="px-3 py-2">{money(f.totalAmount)}</td>
                    <td className="px-3 py-2 text-emerald-700">{money(f.paidAmount)}</td>
                    <td className="px-3 py-2 text-red-600">{money(Math.max(0, f.totalAmount - f.paidAmount))}</td>
                    <td className="px-3 py-2"><StatusBadge status={f.effectiveStatus || f.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-2 rounded-xl bg-mist p-3 text-sm sm:grid-cols-3">
              <p><strong>Total Fee:</strong> {money(summary.totalBilled)}</p>
              <p className="text-emerald-700"><strong>Total Paid:</strong> {money(summary.totalPaid)}</p>
              <p className="text-red-600"><strong>Total Balance:</strong> {money(summary.previousBalance)}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
