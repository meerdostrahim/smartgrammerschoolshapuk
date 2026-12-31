"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Download, Eye, Plus, Search, Trash2, X } from "lucide-react";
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
  Textarea,
  api,
  tdClass,
  thClass,
  useToast,
} from "@/components/ui";
import { computeResult, formatDate, type GradingRule } from "@/lib/utils";

type Result = {
  id: number;
  studentId: number;
  sessionId: number | null;
  examName: string;
  examDate: string | null;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  status: string;
  studentName: string;
  rollNo: string;
  className: string | null;
  sectionName: string | null;
  sessionName: string | null;
  remarks?: string | null;
};

type StudentOption = { id: number; rollNo: string; fullName: string; classId: number | null; className: string | null };

type SubjectRow = { subjectName: string; totalMarks: string; obtainedMarks: string };

export default function ResultsPage() {
  const toast = useToast();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [meta, setMeta] = useState<{
    classes: { id: number; name: string }[];
    sessions: { id: number; name: string; isActive: boolean }[];
    activeSessionId: number | null;
    grading: GradingRule[];
  } | null>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [filters, setFilters] = useState({ q: "", classId: "", examName: "all", sessionId: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Result[]; total: number; pages: number; exams: string[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    studentId: "",
    examName: "",
    examDate: new Date().toISOString().slice(0, 10),
    sessionId: "",
    remarks: "",
  });
  const [rows, setRows] = useState<SubjectRow[]>([{ subjectName: "", totalMarks: "100", obtainedMarks: "" }]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Result | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (perm: string) => permissions.includes(perm);

  useEffect(() => {
    api<{ classes: { id: number; name: string }[]; sessions: { id: number; name: string; isActive: boolean }[]; activeSessionId: number | null; grading: GradingRule[] }>("/api/meta")
      .then(setMeta)
      .catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
    api<{ students: StudentOption[] }>("/api/students?all=1")
      .then((res) => setStudents(res.students ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (filters.q) params.set("q", filters.q);
      if (filters.classId) params.set("classId", filters.classId);
      if (filters.examName !== "all") params.set("examName", filters.examName);
      if (filters.sessionId) params.set("sessionId", filters.sessionId);
      const res = await api<{ items: Result[]; total: number; pages: number; exams: string[] }>(`/api/results?${params}`);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load results");
    } finally {
      setLoading(false);
    }
  }, [filters, page, toast]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const preview = useMemo(() => {
    const grading = meta?.grading ?? [];
    const valid = rows
      .filter((r) => r.subjectName.trim())
      .map((r) => ({ totalMarks: Number(r.totalMarks || 0), obtainedMarks: Number(r.obtainedMarks || 0) }));
    if (!valid.length || !grading.length) return null;
    return computeResult(valid, grading);
  }, [rows, meta]);

  async function prefillSubjects(classId: number | null) {
    if (!classId) return;
    try {
      const res = await api<{ subjects: { name: string }[] }>(`/api/subjects?classId=${classId}`);
      if (res.subjects?.length) {
        setRows(res.subjects.map((s) => ({ subjectName: s.name, totalMarks: "100", obtainedMarks: "" })));
      }
    } catch {
      /* keep manual rows */
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm({
      studentId: "",
      examName: "",
      examDate: new Date().toISOString().slice(0, 10),
      sessionId: meta?.activeSessionId ? String(meta.activeSessionId) : "",
      remarks: "",
    });
    setRows([{ subjectName: "", totalMarks: "100", obtainedMarks: "" }]);
    setFormError(null);
    setModalOpen(true);
  }

  async function openEdit(result: Result) {
    setFormError(null);
    try {
      const res = await api<{ result: Result & { subjects: { subjectName: string; totalMarks: number; obtainedMarks: number }[] } }>(
        `/api/results/${result.id}`,
      );
      const r = res.result;
      setEditingId(r.id);
      setForm({
        studentId: String(r.studentId),
        examName: r.examName,
        examDate: r.examDate ?? "",
        sessionId: r.sessionId ? String(r.sessionId) : "",
        remarks: r.remarks ?? "",
      });
      setRows(
        r.subjects.map((s) => ({
          subjectName: s.subjectName,
          totalMarks: String(s.totalMarks),
          obtainedMarks: String(s.obtainedMarks),
        })),
      );
      setModalOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to open the result");
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const subjects = rows
      .filter((r) => r.subjectName.trim())
      .map((r) => ({
        subjectName: r.subjectName.trim(),
        totalMarks: Number(r.totalMarks || 0),
        obtainedMarks: Number(r.obtainedMarks || 0),
      }));
    if (!form.studentId) {
      setFormError("Please select a student.");
      return;
    }
    if (!form.examName.trim()) {
      setFormError("Examination name is required.");
      return;
    }
    if (!subjects.length) {
      setFormError("Add at least one subject with marks.");
      return;
    }
    const invalid = subjects.find((s) => s.obtainedMarks > s.totalMarks || s.totalMarks <= 0);
    if (invalid) {
      setFormError(`Check the marks entered for "${invalid.subjectName}". Obtained marks cannot exceed total marks.`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        studentId: Number(form.studentId),
        examName: form.examName.trim(),
        examDate: form.examDate,
        sessionId: form.sessionId ? Number(form.sessionId) : null,
        remarks: form.remarks || null,
        subjects,
      };
      if (editingId) {
        await api(`/api/results/${editingId}`, { method: "PATCH", json: payload });
        toast.success("Result updated and recalculated.");
      } else {
        await api("/api/results", { json: payload });
        toast.success("Result saved with automatic percentage and grade.");
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the result.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/api/results/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("Result deleted.");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the result.");
    } finally {
      setDeleting(false);
    }
  }

  if (!can("results.view")) {
    return <EmptyState title="Access denied" message="Your account does not have permission to view examination results." />;
  }

  return (
    <div className="space-y-5">
      <div className="card-shadow rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <Field label="Search">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={filters.q}
                  onChange={(e) => {
                    setPage(1);
                    setFilters((f) => ({ ...f, q: e.target.value }));
                  }}
                  placeholder="Student, roll number or examination"
                  className="pl-9"
                />
              </div>
            </Field>
          </div>
          <Field label="Class">
            <Select
              value={filters.classId}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, classId: e.target.value }));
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
          <Field label="Examination">
            <Select
              value={filters.examName}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, examName: e.target.value }));
              }}
              className="min-w-44"
            >
              <option value="all">All examinations</option>
              {(data?.exams ?? []).map((exam) => (
                <option key={exam} value={exam}>
                  {exam}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Session">
            <Select
              value={filters.sessionId}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, sessionId: e.target.value }));
              }}
              className="min-w-32"
            >
              <option value="">All sessions</option>
              {(meta?.sessions ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => load()}>
              Refresh
            </Button>
            {can("results.add") && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Result
              </Button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading results..." />
      ) : !data || data.items.length === 0 ? (
        <div className="card-shadow rounded-2xl border border-line bg-white">
          <EmptyState
            icon={<Award className="h-5 w-5" />}
            title="No results recorded"
            message="Enter subject marks to automatically calculate totals, percentage and grade."
          />
        </div>
      ) : (
        <TableShell footer={<Pagination page={page} pages={data.pages} total={data.total} onChange={setPage} />}>
          <table className="min-w-full">
            <thead className="bg-navy">
              <tr>
                <th className={thClass}>Student</th>
                <th className={thClass}>Class</th>
                <th className={thClass}>Examination</th>
                <th className={thClass}>Date</th>
                <th className={thClass}>Total</th>
                <th className={thClass}>Obtained</th>
                <th className={thClass}>%</th>
                <th className={thClass}>Grade</th>
                <th className={thClass}>Result</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((result) => (
                <tr key={result.id} className="hover:bg-mist/60">
                  <td className={tdClass}>
                    <p className="font-semibold text-navy">{result.studentName}</p>
                    <p className="text-xs text-slate-500">{result.rollNo}</p>
                  </td>
                  <td className={tdClass}>
                    {result.className ?? "—"} {result.sectionName ? `• ${result.sectionName}` : ""}
                  </td>
                  <td className={tdClass}>{result.examName}</td>
                  <td className={tdClass}>{formatDate(result.examDate)}</td>
                  <td className={tdClass}>{result.totalMarks}</td>
                  <td className={tdClass}>{result.obtainedMarks}</td>
                  <td className={`${tdClass} font-semibold text-navy`}>{Number(result.percentage).toFixed(2)}%</td>
                  <td className={tdClass}>{result.grade}</td>
                  <td className={tdClass}>
                    <StatusBadge status={result.status} />
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <div className="flex justify-end gap-1.5">
                      <Link
                        href={`/results/${result.id}`}
                        className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                        title="View result card"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <a
                        href={`/api/results/${result.id}/pdf`}
                        className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                        title="Download result card PDF"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                      {can("results.edit") && (
                        <button
                          type="button"
                          onClick={() => openEdit(result)}
                          className="rounded-lg border border-line px-2 py-1.5 text-xs font-semibold text-navy transition hover:bg-mist"
                        >
                          Edit
                        </button>
                      )}
                      {can("results.delete") && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(result)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                          title="Delete result"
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

      <Modal
        open={modalOpen}
        title={editingId ? "Edit Examination Result" : "Add Examination Result"}
        subtitle="Totals, percentage, grade and result status are calculated automatically."
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              {editingId ? "Save result" : "Save result"}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student" required className="sm:col-span-2">
              <Select
                value={form.studentId}
                onChange={(e) => {
                  const value = e.target.value;
                  setForm({ ...form, studentId: value });
                  if (!editingId) {
                    const student = students.find((s) => String(s.id) === value);
                    prefillSubjects(student?.classId ?? null);
                  }
                }}
                required
              >
                <option value="">Select student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.rollNo} — {s.fullName} ({s.className ?? "No class"})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Examination Name" required>
              <Input
                value={form.examName}
                onChange={(e) => setForm({ ...form, examName: e.target.value })}
                placeholder="First Term Examination"
                required
              />
            </Field>
            <Field label="Examination Date">
              <Input type="date" value={form.examDate} onChange={(e) => setForm({ ...form, examDate: e.target.value })} />
            </Field>
            <Field label="Academic Session">
              <Select value={form.sessionId} onChange={(e) => setForm({ ...form, sessionId: e.target.value })}>
                <option value="">Not specified</option>
                {(meta?.sessions ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isActive ? "(active)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-navy">Subject Marks</h4>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRows((r) => [...r, { subjectName: "", totalMarks: "100", obtainedMarks: "" }])}
              >
                <Plus className="h-3.5 w-3.5" /> Add subject
              </Button>
            </div>
            <div className="space-y-2">
              {rows.map((row, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1.6fr_1fr_1fr_auto]">
                  <Input
                    placeholder="Subject name"
                    value={row.subjectName}
                    onChange={(e) =>
                      setRows((list) => list.map((item, i) => (i === index ? { ...item, subjectName: e.target.value } : item)))
                    }
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="Total"
                    value={row.totalMarks}
                    onChange={(e) =>
                      setRows((list) => list.map((item, i) => (i === index ? { ...item, totalMarks: e.target.value } : item)))
                    }
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="Obtained"
                    value={row.obtainedMarks}
                    onChange={(e) =>
                      setRows((list) => list.map((item, i) => (i === index ? { ...item, obtainedMarks: e.target.value } : item)))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setRows((list) => list.filter((_, i) => i !== index))}
                    className="grid place-items-center rounded-xl border border-line px-2 text-red-500 transition hover:bg-red-50"
                    title="Remove subject"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {preview && (
            <div className="grid gap-3 rounded-xl border border-line bg-mist p-4 sm:grid-cols-4">
              <PreviewItem label="Total Marks" value={String(preview.totalMarks)} />
              <PreviewItem label="Obtained" value={String(preview.obtainedMarks)} />
              <PreviewItem label="Percentage" value={`${preview.percentage.toFixed(2)}%`} />
              <PreviewItem label="Grade / Result" value={`${preview.grade} • ${preview.status}`} />
            </div>
          )}

          <Field label="Remarks">
            <Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete result"
        message={deleteTarget ? `Delete the ${deleteTarget.examName} result for ${deleteTarget.studentName}?` : ""}
        confirmLabel="Delete result"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function PreviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-navy">{value}</p>
    </div>
  );
}
