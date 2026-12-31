"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FilePlus2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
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
import { formatDate } from "@/lib/utils";
import { admissionSchema } from "@/lib/validation";

type Admission = {
  id: number;
  reference: string;
  studentId: number | null;
  studentName: string;
  fatherName: string;
  dateOfBirth: string | null;
  gender: string;
  bForm: string | null;
  previousClass: string | null;
  classAppliedId: number | null;
  classApplied: string | null;
  previousSchool: string | null;
  guardianName: string | null;
  relationship: string | null;
  contactNumber: string | null;
  alternateContact: string | null;
  address: string | null;
  remarks: string | null;
  photoUrl: string | null;
  status: string;
  sessionName: string | null;
  createdAt: string;
  documents?: { id?: number; docType: string; fileName: string; fileUrl: string }[];
};

type Doc = { docType: string; fileName: string; fileUrl: string };

const DOC_TYPES = ["Student Photograph", "B-Form", "Previous School Certificate", "Other Supporting Document"];

const EMPTY = {
  studentName: "",
  fatherName: "",
  dateOfBirth: "",
  gender: "Male",
  bForm: "",
  previousClass: "",
  classAppliedId: "",
  previousSchool: "",
  guardianName: "",
  relationship: "Father",
  contactNumber: "",
  alternateContact: "",
  address: "",
  remarks: "",
  status: "Pending",
  photoUrl: "",
};

export default function AdmissionsPage() {
  const toast = useToast();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [meta, setMeta] = useState<{ classes: { id: number; name: string }[]; activeSessionId: number | null } | null>(null);
  const [filters, setFilters] = useState({ q: "", status: "all", classId: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Admission[]; total: number; pages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Admission | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [docType, setDocType] = useState(DOC_TYPES[0]!);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [linkStudent, setLinkStudent] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Admission | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (perm: string) => permissions.includes(perm);

  useEffect(() => {
    api<{ classes: { id: number; name: string }[]; activeSessionId: number | null }>("/api/meta")
      .then(setMeta)
      .catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (filters.q) params.set("q", filters.q);
      if (filters.status !== "all") params.set("status", filters.status);
      if (filters.classId) params.set("classId", filters.classId);
      const res = await api<{ items: Admission[]; total: number; pages: number }>(`/api/admissions?${params}`);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load admissions");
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

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, classAppliedId: meta?.classes[0]?.id ? String(meta.classes[0].id) : "" });
    setDocuments([]);
    setLinkStudent(false);
    setFormError(null);
    setModalOpen(true);
  }

  async function openEdit(admission: Admission) {
    setEditing(admission);
    setFormError(null);
    setLinkStudent(false);
    try {
      const res = await api<{ admission: Admission }>(`/api/admissions/${admission.id}`);
      const a = res.admission;
      setForm({
        studentName: a.studentName,
        fatherName: a.fatherName,
        dateOfBirth: a.dateOfBirth ?? "",
        gender: a.gender,
        bForm: a.bForm ?? "",
        previousClass: a.previousClass ?? "",
        classAppliedId: a.classAppliedId ? String(a.classAppliedId) : "",
        previousSchool: a.previousSchool ?? "",
        guardianName: a.guardianName ?? "",
        relationship: a.relationship ?? "",
        contactNumber: a.contactNumber ?? "",
        alternateContact: a.alternateContact ?? "",
        address: a.address ?? "",
        remarks: a.remarks ?? "",
        status: a.status,
        photoUrl: a.photoUrl ?? "",
      });
      setDocuments((a.documents ?? []).map((d) => ({ docType: d.docType, fileName: d.fileName, fileUrl: d.fileUrl })));
      setModalOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to open the admission form");
    }
  }

  async function uploadDocument(file: File | undefined) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type)) {
      toast.error("Only PNG, JPEG, WEBP or PDF documents are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Documents must be smaller than 2 MB.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Unable to read the file."));
        reader.readAsDataURL(file);
      });
      const res = await api<{ upload: { url: string; fileName: string } }>("/api/uploads", {
        json: { fileName: file.name, mimeType: file.type, dataBase64: dataUrl },
      });
      setDocuments((docs) => [...docs, { docType, fileName: res.upload.fileName, fileUrl: res.upload.url }]);
      if (docType === "Student Photograph") setForm((f) => ({ ...f, photoUrl: res.upload.url }));
      toast.success(`${docType} attached.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    let payload: Record<string, unknown>;
    try {
      payload = admissionSchema.parse({
        ...form,
        sessionId: meta?.activeSessionId ?? null,
        photoUrl: form.photoUrl || null,
        documents,
      }) as unknown as Record<string, unknown>;
    } catch (err) {
      const issue = (err as { issues?: { message: string; path: (string | number)[] }[] }).issues?.[0];
      setFormError(issue ? `${issue.path.join(".")}: ${issue.message}` : "Please review the admission form.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const res = await api<{ linkedStudent: { rollNo: string } | null }>(`/api/admissions/${editing.id}`, {
          method: "PATCH",
          json: { ...payload, linkStudent },
        });
        toast.success(
          res.linkedStudent
            ? `Admission updated and linked to student ${res.linkedStudent.rollNo}.`
            : "Admission record updated.",
        );
      } else {
        const res = await api<{ admission: Admission }>("/api/admissions", { json: { ...payload, status: "Pending" } });
        toast.success(`Admission ${res.admission.reference} saved successfully.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the admission.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(admission: Admission, status: string) {
    try {
      await api(`/api/admissions/${admission.id}`, { method: "PATCH", json: { status } });
      toast.success(`${admission.reference} marked as ${status}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update status");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/api/admissions/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`Admission ${deleteTarget.reference} deleted.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the admission.");
    } finally {
      setDeleting(false);
    }
  }

  const classOptions = useMemo(() => meta?.classes ?? [], [meta]);

  if (!can("admissions.view")) {
    return <EmptyState title="Access denied" message="Your account does not have permission to view admission records." />;
  }

  return (
    <div className="space-y-5">
      <div className="card-shadow rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <Field label="Search">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={filters.q}
                  onChange={(e) => {
                    setPage(1);
                    setFilters((f) => ({ ...f, q: e.target.value }));
                  }}
                  placeholder="Reference, student or father name"
                  className="pl-9"
                />
              </div>
            </Field>
          </div>
          <Field label="Class applied for">
            <Select
              value={filters.classId}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, classId: e.target.value }));
              }}
              className="min-w-36"
            >
              <option value="">All classes</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select
              value={filters.status}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, status: e.target.value }));
              }}
              className="min-w-32"
            >
              {["all", "Pending", "Approved", "Rejected"].map((s) => (
                <option key={s} value={s}>
                  {s === "all" ? "All statuses" : s}
                </option>
              ))}
            </Select>
          </Field>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => load()}>
              Refresh
            </Button>
            {can("admissions.add") && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                New Admission
              </Button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading admissions..." />
      ) : !data || data.items.length === 0 ? (
        <div className="card-shadow rounded-2xl border border-line bg-white">
          <EmptyState
            icon={<FilePlus2 className="h-5 w-5" />}
            title="No admission records"
            message="Start a new admission application to see it listed here."
            action={
              can("admissions.add") ? (
                <Button className="mt-3" onClick={openCreate}>
                  <Plus className="h-4 w-4" /> New Admission
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <TableShell footer={<Pagination page={page} pages={data.pages} total={data.total} onChange={setPage} />}>
          <table className="min-w-full">
            <thead className="bg-navy">
              <tr>
                <th className={thClass}>Reference</th>
                <th className={thClass}>Student</th>
                <th className={thClass}>Father Name</th>
                <th className={thClass}>Class Applied</th>
                <th className={thClass}>Guardian Contact</th>
                <th className={thClass}>Applied On</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((admission) => (
                <tr key={admission.id} className="hover:bg-mist/60">
                  <td className={`${tdClass} font-semibold text-navy`}>{admission.reference}</td>
                  <td className={tdClass}>{admission.studentName}</td>
                  <td className={tdClass}>{admission.fatherName}</td>
                  <td className={tdClass}>{admission.classApplied ?? "—"}</td>
                  <td className={tdClass}>{admission.contactNumber ?? "—"}</td>
                  <td className={tdClass}>{formatDate(admission.createdAt)}</td>
                  <td className={tdClass}>
                    <StatusBadge status={admission.status} />
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <div className="flex justify-end gap-1.5">
                      <a
                        href={`/api/admissions/${admission.id}/pdf`}
                        className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                        title="Download application PDF"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                      <a
                        href={`/api/admissions/${admission.id}/pdf?inline=1`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                        title="Print application"
                      >
                        <Printer className="h-4 w-4" />
                      </a>
                      {can("admissions.edit") && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(admission)}
                            className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                            title="Edit admission"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {admission.status === "Pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateStatus(admission, "Approved")}
                                className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 transition hover:bg-emerald-50"
                                title="Approve"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => updateStatus(admission, "Rejected")}
                                className="rounded-lg border border-amber-200 p-1.5 text-warn transition hover:bg-amber-50"
                                title="Reject"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </>
                      )}
                      {can("admissions.delete") && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(admission)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                          title="Delete admission"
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
        title={editing ? `Edit Admission • ${editing.reference}` : "New Admission Application"}
        subtitle="Complete the student, guardian and document information."
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              {editing ? "Save changes" : "Save admission"}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-5">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}

          <div>
            <h4 className="mb-3 text-sm font-semibold text-navy">Student Information</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Student Name" required>
                <Input value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} required />
              </Field>
              <Field label="Father's Name" required>
                <Input value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} required />
              </Field>
              <Field label="Date of Birth">
                <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
              </Field>
              <Field label="Gender">
                <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </Select>
              </Field>
              <Field label="B-Form / CNIC">
                <Input value={form.bForm} onChange={(e) => setForm({ ...form, bForm: e.target.value })} />
              </Field>
              <Field label="Previous Class">
                <Input value={form.previousClass} onChange={(e) => setForm({ ...form, previousClass: e.target.value })} />
              </Field>
              <Field label="Class Applied For" required>
                <Select value={form.classAppliedId} onChange={(e) => setForm({ ...form, classAppliedId: e.target.value })} required>
                  <option value="">Select class</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Previous School">
                <Input value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} />
              </Field>
            </div>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-navy">Guardian Information</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Guardian Name">
                <Input value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} />
              </Field>
              <Field label="Relationship">
                <Input value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} />
              </Field>
              <Field label="Contact Number">
                <Input value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
              </Field>
              <Field label="Alternative Contact">
                <Input value={form.alternateContact} onChange={(e) => setForm({ ...form, alternateContact: e.target.value })} />
              </Field>
              <Field label="Residential Address" className="sm:col-span-2">
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </Field>
            </div>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-navy">Documents</h4>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
              <Field label="Document type">
                <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
                  {DOC_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Attach file" hint="PNG, JPEG, WEBP or PDF up to 2 MB">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => uploadDocument(e.target.files?.[0])}
                  className="w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
              </Field>
            </div>
            {documents.length > 0 && (
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
                {documents.map((doc, index) => (
                  <li key={`${doc.fileUrl}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2 text-slate-600">
                      <Paperclip className="h-3.5 w-3.5 text-navy" />
                      <span className="font-medium text-navy">{doc.docType}</span>
                      <span className="truncate text-xs text-slate-400">{doc.fileName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDocuments((docs) => docs.filter((_, i) => i !== index))}
                      className="rounded-lg p-1 text-red-500 transition hover:bg-red-50"
                      title="Remove document"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {editing && can("admissions.edit") && (
            <div className="grid gap-4 rounded-xl border border-line bg-mist p-4 sm:grid-cols-2">
              <Field label="Admission Status">
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {["Pending", "Approved", "Rejected"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </Field>
              {can("students.add") && !editing.studentId && (
                <label className="flex items-end gap-2 pb-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={linkStudent}
                    onChange={(e) => setLinkStudent(e.target.checked)}
                    className="h-4 w-4 accent-[#011658]"
                  />
                  Create a student record with a new roll number when approved
                </label>
              )}
            </div>
          )}

          <Field label="Remarks">
            <Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete admission application"
        message={deleteTarget ? `Delete admission ${deleteTarget.reference} for ${deleteTarget.studentName}? This cannot be undone from the interface.` : ""}
        confirmLabel="Delete admission"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
