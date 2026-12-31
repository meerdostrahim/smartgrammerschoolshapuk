"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Printer, Receipt, Search, Trash2, Wallet } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Pagination,
  Select,
  Spinner,
  StatusBadge,
  TableShell,
  Tabs,
  api,
  tdClass,
  thClass,
  useToast,
} from "@/components/ui";
import { formatDate, money, recentMonths } from "@/lib/utils";

type Fee = {
  id: number;
  studentId: number;
  feeMonth: string;
  tuitionFee: number;
  admissionFee: number;
  examinationFee: number;
  otherCharges: number;
  otherChargesLabel: string | null;
  totalAmount: number;
  paidAmount: number;
  dueDate: string | null;
  paidDate: string | null;
  paymentStatus: string;
  effectiveStatus: string;
  studentName: string;
  rollNo: string;
  className: string | null;
  sectionName: string | null;
  challanId: number | null;
  challanNo: string | null;
  challanStatus: string | null;
};

type Challan = {
  id: number;
  challanNo: string;
  serialNo: string;
  issueDate: string;
  dueDate: string | null;
  totalAmount: number;
  status: string;
  studentName: string;
  rollNo: string;
  className: string | null;
  sectionName: string | null;
  feeMonth: string;
  paidAmount: number;
  paymentStatus: string;
};

type StudentOption = { id: number; rollNo: string; fullName: string; classId: number | null; className: string | null };

const MONTH_OPTIONS = recentMonths(15).reverse();

export default function FeesPage() {
  const toast = useToast();
  const [tab, setTab] = useState("fees");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [meta, setMeta] = useState<{ classes: { id: number; name: string }[]; school: { feeCategories?: string[] } } | null>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);

  // fee state
  const [feeFilters, setFeeFilters] = useState({ q: "", feeMonth: "all", paymentStatus: "all", classId: "" });
  const [feePage, setFeePage] = useState(1);
  const [feeData, setFeeData] = useState<{ items: Fee[]; total: number; pages: number; months: string[] } | null>(null);
  const [feeLoading, setFeeLoading] = useState(true);

  // challan state
  const [challanFilters, setChallanFilters] = useState({ q: "", feeMonth: "all", status: "all", classId: "" });
  const [challanPage, setChallanPage] = useState(1);
  const [challanData, setChallanData] = useState<{ items: Challan[]; total: number; pages: number } | null>(null);
  const [challanLoading, setChallanLoading] = useState(false);

  const [feeModal, setFeeModal] = useState(false);
  const [feeForm, setFeeForm] = useState({
    studentId: "",
    feeMonth: MONTH_OPTIONS[0] ?? "",
    tuitionFee: "1500",
    admissionFee: "0",
    examinationFee: "0",
    otherCharges: "0",
    otherChargesLabel: "",
    dueDate: new Date().toISOString().slice(0, 10),
    paidAmount: "0",
    remarks: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [payTarget, setPayTarget] = useState<Fee | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payRemarks, setPayRemarks] = useState("");
  const [paying, setPaying] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Fee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Challan | null>(null);

  const can = (perm: string) => permissions.includes(perm);

  useEffect(() => {
    const initialTab = new URLSearchParams(window.location.search).get("tab");
    if (initialTab === "challans") {
      const id = setTimeout(() => setTab("challans"), 0);
      api<{ classes: { id: number; name: string }[]; school: { feeCategories?: string[] } }>("/api/meta")
        .then(setMeta)
        .catch(() => undefined);
      api<{ user: { permissions: string[] } | null }>("/api/auth/me")
        .then((me) => setPermissions(me.user?.permissions ?? []))
        .catch(() => undefined);
      api<{ students: StudentOption[] }>("/api/students?all=1")
        .then((res) => setStudents(res.students ?? []))
        .catch(() => undefined);
      return () => clearTimeout(id);
    }
    api<{ classes: { id: number; name: string }[]; school: { feeCategories?: string[] } }>("/api/meta")
      .then(setMeta)
      .catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
    api<{ students: StudentOption[] }>("/api/students?all=1")
      .then((res) => setStudents(res.students ?? []))
      .catch(() => undefined);
  }, []);

  const loadFees = useCallback(async () => {
    setFeeLoading(true);
    try {
      const params = new URLSearchParams({ page: String(feePage), pageSize: "10" });
      if (feeFilters.q) params.set("q", feeFilters.q);
      if (feeFilters.feeMonth !== "all") params.set("feeMonth", feeFilters.feeMonth);
      if (feeFilters.paymentStatus !== "all") params.set("paymentStatus", feeFilters.paymentStatus);
      if (feeFilters.classId) params.set("classId", feeFilters.classId);
      const res = await api<{ items: Fee[]; total: number; pages: number; months: string[] }>(`/api/fees?${params}`);
      setFeeData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load fee records");
    } finally {
      setFeeLoading(false);
    }
  }, [feeFilters, feePage, toast]);

  const loadChallans = useCallback(async () => {
    setChallanLoading(true);
    try {
      const params = new URLSearchParams({ page: String(challanPage), pageSize: "10" });
      if (challanFilters.q) params.set("q", challanFilters.q);
      if (challanFilters.feeMonth !== "all") params.set("feeMonth", challanFilters.feeMonth);
      if (challanFilters.status !== "all") params.set("status", challanFilters.status);
      if (challanFilters.classId) params.set("classId", challanFilters.classId);
      const res = await api<{ items: Challan[]; total: number; pages: number }>(`/api/challans?${params}`);
      setChallanData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load challans");
    } finally {
      setChallanLoading(false);
    }
  }, [challanFilters, challanPage, toast]);

  useEffect(() => {
    if (tab !== "fees") return;
    const id = setTimeout(() => {
      void loadFees();
    }, 0);
    return () => clearTimeout(id);
  }, [tab, loadFees]);

  useEffect(() => {
    if (tab !== "challans") return;
    const id = setTimeout(() => {
      void loadChallans();
    }, 0);
    return () => clearTimeout(id);
  }, [tab, loadChallans]);

  const formTotal = useMemo(
    () =>
      Number(feeForm.tuitionFee || 0) +
      Number(feeForm.admissionFee || 0) +
      Number(feeForm.examinationFee || 0) +
      Number(feeForm.otherCharges || 0),
    [feeForm],
  );

  async function createFee(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!feeForm.studentId) {
      setFormError("Please select a student.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/fees", {
        json: {
          studentId: Number(feeForm.studentId),
          feeMonth: feeForm.feeMonth,
          tuitionFee: Number(feeForm.tuitionFee || 0),
          admissionFee: Number(feeForm.admissionFee || 0),
          examinationFee: Number(feeForm.examinationFee || 0),
          otherCharges: Number(feeForm.otherCharges || 0),
          otherChargesLabel: feeForm.otherChargesLabel || null,
          dueDate: feeForm.dueDate,
          paidAmount: Number(feeForm.paidAmount || 0),
          remarks: feeForm.remarks || null,
        },
      });
      toast.success(`Fee record saved for ${feeForm.feeMonth}.`);
      setFeeModal(false);
      setFeeForm((f) => ({ ...f, studentId: "", paidAmount: "0", admissionFee: "0", examinationFee: "0", otherCharges: "0", otherChargesLabel: "", remarks: "" }));
      await loadFees();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the fee record.");
    } finally {
      setSaving(false);
    }
  }

  async function savePayment() {
    if (!payTarget) return;
    setPaying(true);
    try {
      await api(`/api/fees/${payTarget.id}`, {
        method: "PATCH",
        json: { paidAmount: Number(payAmount || 0), paidDate: payDate, remarks: payRemarks || null },
      });
      toast.success("Payment recorded successfully.");
      setPayTarget(null);
      await loadFees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to record the payment.");
    } finally {
      setPaying(false);
    }
  }

  async function generateChallan(fee: Fee) {
    try {
      const res = await api<{ challan: { challanNo: string } }>("/api/challans", { json: { feeId: fee.id } });
      toast.success(`Challan ${res.challan.challanNo} generated.`);
      await loadFees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to generate the challan.");
    }
  }

  async function deleteFee() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/api/fees/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("Fee record deleted and its challan cancelled.");
      setDeleteTarget(null);
      await loadFees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the fee record.");
    } finally {
      setDeleting(false);
    }
  }

  async function cancelChallan() {
    if (!cancelTarget) return;
    setDeleting(true);
    try {
      await api(`/api/challans/${cancelTarget.id}`, { method: "DELETE" });
      toast.success(`${cancelTarget.challanNo} cancelled. The number stays permanently reserved.`);
      setCancelTarget(null);
      await loadChallans();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to cancel the challan.");
    } finally {
      setDeleting(false);
    }
  }

  if (!can("fees.view")) {
    return <EmptyState title="Access denied" message="Your account does not have permission to view fee records." />;
  }

  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { key: "fees", label: "Fee Records", icon: <Wallet className="h-4 w-4" /> },
          { key: "challans", label: "Fee Challans", icon: <Receipt className="h-4 w-4" /> },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "fees" && (
        <>
          <div className="card-shadow rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-48 flex-1">
                <Field label="Search">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={feeFilters.q}
                      onChange={(e) => {
                        setFeePage(1);
                        setFeeFilters((f) => ({ ...f, q: e.target.value }));
                      }}
                      placeholder="Student name or roll number"
                      className="pl-9"
                    />
                  </div>
                </Field>
              </div>
              <Field label="Fee month">
                <Select
                  value={feeFilters.feeMonth}
                  onChange={(e) => {
                    setFeePage(1);
                    setFeeFilters((f) => ({ ...f, feeMonth: e.target.value }));
                  }}
                  className="min-w-40"
                >
                  <option value="all">All months</option>
                  {(feeData?.months ?? []).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status">
                <Select
                  value={feeFilters.paymentStatus}
                  onChange={(e) => {
                    setFeePage(1);
                    setFeeFilters((f) => ({ ...f, paymentStatus: e.target.value }));
                  }}
                  className="min-w-32"
                >
                  {["all", "Paid", "Unpaid", "Partial", "Overdue"].map((s) => (
                    <option key={s} value={s}>
                      {s === "all" ? "All statuses" : s}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Class">
                <Select
                  value={feeFilters.classId}
                  onChange={(e) => {
                    setFeePage(1);
                    setFeeFilters((f) => ({ ...f, classId: e.target.value }));
                  }}
                  className="min-w-32"
                >
                  <option value="">All classes</option>
                  {(meta?.classes ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" onClick={() => loadFees()}>
                  Refresh
                </Button>
                {can("fees.add") && (
                  <Button
                    onClick={() => {
                      setFormError(null);
                      setFeeModal(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Fee
                  </Button>
                )}
              </div>
            </div>
          </div>

          {feeLoading ? (
            <Spinner label="Loading fee records..." />
          ) : !feeData || feeData.items.length === 0 ? (
            <div className="card-shadow rounded-2xl border border-line bg-white">
              <EmptyState title="No fee records" message="Add a fee entry to begin tracking payments." />
            </div>
          ) : (
            <TableShell
              footer={<Pagination page={feePage} pages={feeData.pages} total={feeData.total} onChange={setFeePage} />}
            >
              <table className="min-w-full">
                <thead className="bg-navy">
                  <tr>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Class</th>
                    <th className={thClass}>Fee Month</th>
                    <th className={thClass}>Total</th>
                    <th className={thClass}>Paid</th>
                    <th className={thClass}>Balance</th>
                    <th className={thClass}>Due Date</th>
                    <th className={thClass}>Status</th>
                    <th className={`${thClass} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {feeData.items.map((fee) => (
                    <tr key={fee.id} className="hover:bg-mist/60">
                      <td className={tdClass}>
                        <p className="font-semibold text-navy">{fee.studentName}</p>
                        <p className="text-xs text-slate-500">{fee.rollNo}</p>
                      </td>
                      <td className={tdClass}>
                        {fee.className ?? "—"} {fee.sectionName ? `• ${fee.sectionName}` : ""}
                      </td>
                      <td className={tdClass}>{fee.feeMonth}</td>
                      <td className={tdClass}>{money(fee.totalAmount)}</td>
                      <td className={tdClass}>{money(fee.paidAmount)}</td>
                      <td className={`${tdClass} font-semibold ${fee.totalAmount - fee.paidAmount > 0 ? "text-warn" : "text-emerald-700"}`}>
                        {money(Math.max(fee.totalAmount - fee.paidAmount, 0))}
                      </td>
                      <td className={tdClass}>{formatDate(fee.dueDate)}</td>
                      <td className={tdClass}>
                        <StatusBadge status={fee.effectiveStatus} />
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <div className="flex justify-end gap-1.5">
                          {can("fees.edit") && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(fee);
                                setPayAmount(String(fee.paidAmount));
                                setPayDate(fee.paidDate ?? new Date().toISOString().slice(0, 10));
                                setPayRemarks("");
                              }}
                              className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                              title="Record payment / edit fee"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {fee.challanId ? (
                            <>
                              <a
                                href={`/api/challans/${fee.challanId}/pdf`}
                                className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1.5 text-xs font-semibold text-navy transition hover:bg-mist"
                                title="Download challan PDF"
                              >
                                <Download className="h-3.5 w-3.5" /> {fee.challanNo}
                              </a>
                              <a
                                href={`/api/challans/${fee.challanId}/pdf?inline=1`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-navy/20 bg-navy/5 px-2 py-1.5 text-xs font-semibold text-navy transition hover:bg-navy hover:text-white"
                                title="Print challan"
                              >
                                <Printer className="h-3.5 w-3.5" /> Print
                              </a>
                            </>
                          ) : (
                            can("fees.generate_challan") && (
                              <Button size="sm" variant="gold" onClick={() => generateChallan(fee)}>
                                <Receipt className="h-3.5 w-3.5" />
                                Challan
                              </Button>
                            )
                          )}
                          {can("fees.delete") && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(fee)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                              title="Delete fee record"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
          )}
        </>
      )}

      {tab === "challans" && (
        <>
          <div className="card-shadow rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-48 flex-1">
                <Field label="Search">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={challanFilters.q}
                      onChange={(e) => {
                        setChallanPage(1);
                        setChallanFilters((f) => ({ ...f, q: e.target.value }));
                      }}
                      placeholder="Challan number, student or roll number"
                      className="pl-9"
                    />
                  </div>
                </Field>
              </div>
              <Field label="Fee month">
                <Select
                  value={challanFilters.feeMonth}
                  onChange={(e) => {
                    setChallanPage(1);
                    setChallanFilters((f) => ({ ...f, feeMonth: e.target.value }));
                  }}
                  className="min-w-40"
                >
                  <option value="all">All months</option>
                  {(feeData?.months ?? []).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status">
                <Select
                  value={challanFilters.status}
                  onChange={(e) => {
                    setChallanPage(1);
                    setChallanFilters((f) => ({ ...f, status: e.target.value }));
                  }}
                  className="min-w-32"
                >
                  {["all", "Issued", "Paid", "Cancelled"].map((s) => (
                    <option key={s} value={s}>
                      {s === "all" ? "All statuses" : s}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Class">
                <Select
                  value={challanFilters.classId}
                  onChange={(e) => {
                    setChallanPage(1);
                    setChallanFilters((f) => ({ ...f, classId: e.target.value }));
                  }}
                  className="min-w-32"
                >
                  <option value="">All classes</option>
                  {(meta?.classes ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="ml-auto">
                <Button variant="secondary" onClick={() => loadChallans()}>
                  Refresh
                </Button>
              </div>
            </div>
          </div>

          {challanLoading ? (
            <Spinner label="Loading challans..." />
          ) : !challanData || challanData.items.length === 0 ? (
            <div className="card-shadow rounded-2xl border border-line bg-white">
              <EmptyState
                icon={<Receipt className="h-5 w-5" />}
                title="No challans generated"
                message="Generate a challan from any unpaid fee record to see it here."
              />
            </div>
          ) : (
            <TableShell
              footer={
                <Pagination
                  page={challanPage}
                  pages={challanData.pages}
                  total={challanData.total}
                  onChange={setChallanPage}
                />
              }
            >
              <table className="min-w-full">
                <thead className="bg-navy">
                  <tr>
                    <th className={thClass}>Challan No</th>
                    <th className={thClass}>Serial No</th>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Class</th>
                    <th className={thClass}>Fee Month</th>
                    <th className={thClass}>Amount</th>
                    <th className={thClass}>Issued</th>
                    <th className={thClass}>Due</th>
                    <th className={thClass}>Status</th>
                    <th className={`${thClass} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {challanData.items.map((challan) => (
                    <tr key={challan.id} className="hover:bg-mist/60">
                      <td className={`${tdClass} font-semibold text-navy`}>{challan.challanNo}</td>
                      <td className={tdClass}>{challan.serialNo}</td>
                      <td className={tdClass}>
                        <p className="font-medium">{challan.studentName}</p>
                        <p className="text-xs text-slate-500">{challan.rollNo}</p>
                      </td>
                      <td className={tdClass}>
                        {challan.className ?? "—"} {challan.sectionName ? `• ${challan.sectionName}` : ""}
                      </td>
                      <td className={tdClass}>{challan.feeMonth}</td>
                      <td className={tdClass}>{money(challan.totalAmount)}</td>
                      <td className={tdClass}>{formatDate(challan.issueDate)}</td>
                      <td className={tdClass}>{formatDate(challan.dueDate)}</td>
                      <td className={tdClass}>
                        <StatusBadge status={challan.status} />
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <div className="flex justify-end gap-1.5">
                          <a
                            href={`/api/challans/${challan.id}/pdf`}
                            className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                            title="Download PDF"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                          <a
                            href={`/api/challans/${challan.id}/pdf?inline=1`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                            title="Print challan"
                          >
                            <Printer className="h-4 w-4" />
                          </a>
                          {can("fees.delete") && challan.status !== "Cancelled" && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(challan)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                              title="Cancel challan"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
          )}
        </>
      )}

      {/* add fee modal */}
      <Modal
        open={feeModal}
        title="Add Fee Entry"
        subtitle="Record tuition, admission, examination and other charges for a student."
        onClose={() => setFeeModal(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFeeModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={createFee} loading={saving}>
              Save fee record
            </Button>
          </>
        }
      >
        <form onSubmit={createFee} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student" required className="sm:col-span-2">
              <Select value={feeForm.studentId} onChange={(e) => setFeeForm({ ...feeForm, studentId: e.target.value })} required>
                <option value="">Select student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.rollNo} — {s.fullName} ({s.className ?? "No class"})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fee Month / Term" required>
              <Select value={feeForm.feeMonth} onChange={(e) => setFeeForm({ ...feeForm, feeMonth: e.target.value })}>
                {MONTH_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Due Date">
              <Input type="date" value={feeForm.dueDate} onChange={(e) => setFeeForm({ ...feeForm, dueDate: e.target.value })} />
            </Field>
            <Field label="Tuition Fee">
              <Input
                type="number"
                min={0}
                value={feeForm.tuitionFee}
                onChange={(e) => setFeeForm({ ...feeForm, tuitionFee: e.target.value })}
              />
            </Field>
            <Field label="Admission Fee">
              <Input
                type="number"
                min={0}
                value={feeForm.admissionFee}
                onChange={(e) => setFeeForm({ ...feeForm, admissionFee: e.target.value })}
              />
            </Field>
            <Field label="Examination Fee">
              <Input
                type="number"
                min={0}
                value={feeForm.examinationFee}
                onChange={(e) => setFeeForm({ ...feeForm, examinationFee: e.target.value })}
              />
            </Field>
            <Field label="Other Charges">
              <Input
                type="number"
                min={0}
                value={feeForm.otherCharges}
                onChange={(e) => setFeeForm({ ...feeForm, otherCharges: e.target.value })}
              />
            </Field>
            <Field label="Other Charges Category">
              <Select
                value={feeForm.otherChargesLabel}
                onChange={(e) => setFeeForm({ ...feeForm, otherChargesLabel: e.target.value })}
              >
                <option value="">Not applicable</option>
                {(meta?.school.feeCategories ?? []).map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Amount Already Paid">
              <Input
                type="number"
                min={0}
                value={feeForm.paidAmount}
                onChange={(e) => setFeeForm({ ...feeForm, paidAmount: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-line bg-mist px-4 py-3">
            <span className="text-sm font-medium text-slate-600">Total payable</span>
            <span className="text-lg font-semibold text-navy">{money(formTotal)}</span>
          </div>
        </form>
      </Modal>

      {/* payment modal */}
      <Modal
        open={!!payTarget}
        title={payTarget ? `Record Payment • ${payTarget.studentName}` : "Record Payment"}
        subtitle={payTarget ? `${payTarget.rollNo} • ${payTarget.feeMonth} • Total ${money(payTarget.totalAmount)}` : ""}
        onClose={() => setPayTarget(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)} disabled={paying}>
              Cancel
            </Button>
            <Button onClick={savePayment} loading={paying}>
              Save payment
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Paid amount" required>
            <Input type="number" min={0} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </Field>
          <Field label="Payment date">
            <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </Field>
          <Field label="Remarks">
            <Input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional note" />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete fee record"
        message={
          deleteTarget
            ? `Delete the ${deleteTarget.feeMonth} fee record for ${deleteTarget.studentName}? Any linked challan will be cancelled and cannot be reissued with the same number.`
            : ""
        }
        confirmLabel="Delete record"
        loading={deleting}
        onConfirm={deleteFee}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!cancelTarget}
        title="Cancel challan"
        message={cancelTarget ? `Cancel challan ${cancelTarget.challanNo}? The serial number will stay permanently reserved.` : ""}
        confirmLabel="Cancel challan"
        loading={deleting}
        onConfirm={cancelChallan}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
