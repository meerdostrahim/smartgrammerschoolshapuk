"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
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
  api,
  tdClass,
  thClass,
  useToast,
} from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { studentSchema } from "@/lib/validation";

type Student = {
  id: number;
  rollNo: string;
  fullName: string;
  fatherName: string;
  gender: string;
  dateOfBirth: string | null;
  classId: number | null;
  sectionId: number | null;
  className: string | null;
  sectionName: string | null;
  contactNumber: string | null;
  guardianContact: string | null;
  photoUrl: string | null;
  admissionDate: string | null;
  status: string;
  cnic?: string | null;
  address?: string | null;
};

type Meta = {
  classes: { id: number; name: string }[];
  sections: { id: number; classId: number; name: string }[];
};

type StudentForm = {
  fullName: string;
  fatherName: string;
  cnic: string;
  dateOfBirth: string;
  gender: string;
  classId: string;
  sectionId: string;
  address: string;
  contactNumber: string;
  guardianContact: string;
  photoUrl: string;
  admissionDate: string;
  status: string;
};

const EMPTY_FORM: StudentForm = {
  fullName: "",
  fatherName: "",
  cnic: "",
  dateOfBirth: "",
  gender: "Male",
  classId: "",
  sectionId: "",
  address: "",
  contactNumber: "",
  guardianContact: "",
  photoUrl: "",
  admissionDate: new Date().toISOString().slice(0, 10),
  status: "Active",
};

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

export default function StudentsPage() {
  const toast = useToast();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [filters, setFilters] = useState({ q: "", classId: "", sectionId: "", status: "all" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Student[]; total: number; pages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (perm: string) => permissions.includes(perm);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q");
    const id = initial ? setTimeout(() => setFilters((f) => ({ ...f, q: initial })), 0) : null;
    api<Meta>("/api/meta").then(setMeta).catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
    return () => {
      if (id !== null) clearTimeout(id);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (filters.q) params.set("q", filters.q);
      if (filters.classId) params.set("classId", filters.classId);
      if (filters.sectionId) params.set("sectionId", filters.sectionId);
      if (filters.status !== "all") params.set("status", filters.status);
      const result = await api<{ items: Student[]; total: number; pages: number }>(`/api/students?${params.toString()}`);
      setData(result);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load students");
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

  const sectionOptions = useMemo(
    () => (meta?.sections ?? []).filter((s) => !filters.classId || s.classId === Number(filters.classId)),
    [meta, filters.classId],
  );

  const formSections = useMemo(
    () => (meta?.sections ?? []).filter((s) => Number(form.classId) === s.classId),
    [meta, form.classId],
  );

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, classId: meta?.classes[0]?.id ? String(meta.classes[0].id) : "" });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      fullName: student.fullName,
      fatherName: student.fatherName,
      cnic: student.cnic ?? "",
      dateOfBirth: student.dateOfBirth ?? "",
      gender: student.gender,
      classId: student.classId ? String(student.classId) : "",
      sectionId: student.sectionId ? String(student.sectionId) : "",
      address: student.address ?? "",
      contactNumber: student.contactNumber ?? "",
      guardianContact: student.guardianContact ?? "",
      photoUrl: student.photoUrl ?? "",
      admissionDate: student.admissionDate ?? new Date().toISOString().slice(0, 10),
      status: student.status,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function submitForm(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    let payload: Record<string, unknown>;
    try {
      const parsed = studentSchema.parse({
        ...form,
        cnic: form.cnic,
        dateOfBirth: form.dateOfBirth,
        sectionId: form.sectionId ? Number(form.sectionId) : null,
        address: form.address,
        contactNumber: form.contactNumber,
        guardianContact: form.guardianContact,
        photoUrl: form.photoUrl,
        admissionDate: form.admissionDate,
      });
      payload = parsed as unknown as Record<string, unknown>;
    } catch (err) {
      const issue = (err as { issues?: { message: string; path: (string | number)[] }[] }).issues?.[0];
      setFormError(issue ? `${issue.path.join(".")}: ${issue.message}` : "Please review the form values.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api(`/api/students/${editing.id}`, { method: "PATCH", json: payload });
        toast.success(`${form.fullName} updated successfully.`);
      } else {
        const res = await api<{ student: Student }>("/api/students", { json: payload });
        toast.success(`Student registered with roll number ${res.student.rollNo}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save the student record.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("Only PNG, JPEG or WEBP images are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Photograph must be smaller than 2 MB.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Unable to read the selected file."));
        reader.readAsDataURL(file);
      });
      const res = await api<{ upload: { url: string } }>("/api/uploads", {
        json: { fileName: file.name, mimeType: file.type, dataBase64: dataUrl },
      });
      setForm((f) => ({ ...f, photoUrl: res.upload.url }));
      toast.success("Photograph uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/api/students/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`${deleteTarget.fullName} archived. The roll number is never reused.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the student.");
    } finally {
      setDeleting(false);
    }
  }

  if (!can("students.view")) {
    return <EmptyState title="Access denied" message="Your account does not have permission to view student records." />;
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
                  placeholder="Name, roll number or contact"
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
                setFilters((f) => ({ ...f, classId: e.target.value, sectionId: "" }));
              }}
              className="min-w-36"
            >
              <option value="">All classes</option>
              {(meta?.classes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section">
            <Select
              value={filters.sectionId}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, sectionId: e.target.value }));
              }}
              className="min-w-28"
            >
              <option value="">All sections</option>
              {sectionOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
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
              {["all", "Active", "Inactive", "Graduated", "Left"].map((s) => (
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
            {can("students.add") && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Student
              </Button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading student registry..." />
      ) : !data || data.items.length === 0 ? (
        <div className="card-shadow rounded-2xl border border-line bg-white">
          <EmptyState
            icon={<UserRound className="h-5 w-5" />}
            title="No students found"
            message="Adjust the search filters or register a new student to get started."
            action={
              can("students.add") ? (
                <Button className="mt-3" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Student
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <TableShell
          footer={<Pagination page={page} pages={data.pages} total={data.total} onChange={setPage} />}
        >
          <table className="min-w-full">
            <thead className="bg-navy">
              <tr>
                <th className={thClass}>Roll No</th>
                <th className={thClass}>Student</th>
                <th className={thClass}>Father Name</th>
                <th className={thClass}>Class / Section</th>
                <th className={thClass}>Contact</th>
                <th className={thClass}>Admission</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((student) => (
                <tr key={student.id} className="hover:bg-mist/60">
                  <td className={`${tdClass} font-semibold text-navy`}>{student.rollNo}</td>
                  <td className={tdClass}>
                    <div className="flex items-center gap-3">
                      {student.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={student.photoUrl}
                          alt={student.fullName}
                          className="h-9 w-9 rounded-full border border-line object-cover"
                        />
                      ) : (
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-navy/8 text-xs font-bold text-navy">
                          {student.fullName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span className="font-medium">{student.fullName}</span>
                    </div>
                  </td>
                  <td className={tdClass}>{student.fatherName}</td>
                  <td className={tdClass}>
                    {student.className ?? "—"} {student.sectionName ? `• ${student.sectionName}` : ""}
                  </td>
                  <td className={tdClass}>{student.contactNumber ?? "—"}</td>
                  <td className={tdClass}>{formatDate(student.admissionDate)}</td>
                  <td className={tdClass}>
                    <StatusBadge status={student.status} />
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <div className="flex justify-end gap-1.5">
                      <Link
                        href={`/students/${student.id}`}
                        className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                        title="View profile"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      {can("students.edit") && (
                        <button
                          type="button"
                          onClick={() => openEdit(student)}
                          className="rounded-lg border border-line p-1.5 text-navy transition hover:bg-mist"
                          title="Edit student"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {can("students.delete") && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(student)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                          title="Delete student"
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
        title={editing ? `Edit Student • ${editing.rollNo}` : "Register New Student"}
        subtitle={
          editing
            ? "Roll numbers are permanent and can never be changed or reused."
            : "A unique roll number (SGSPK-001, SGSPK-002, ...) is generated automatically on save."
        }
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submitForm} loading={saving}>
              {editing ? "Save changes" : "Register student"}
            </Button>
          </>
        }
      >
        <form onSubmit={submitForm} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student Full Name" required>
              <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </Field>
            <Field label="Father's Name" required>
              <Input value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} required />
            </Field>
            <Field label="CNIC / B-Form">
              <Input value={form.cnic} onChange={(e) => setForm({ ...form, cnic: e.target.value })} placeholder="71502-1234567-1" />
            </Field>
            <Field label="Date of Birth">
              <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Gender" required>
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </Select>
            </Field>
            <Field label="Class" required>
              <Select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: "" })}
                required
              >
                <option value="">Select class</option>
                {(meta?.classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Section">
              <Select value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
                <option value="">Not assigned</option>
                {formSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Student Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {["Active", "Inactive", "Graduated", "Left"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Contact Number">
              <Input value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
            </Field>
            <Field label="Parent / Guardian Contact">
              <Input value={form.guardianContact} onChange={(e) => setForm({ ...form, guardianContact: e.target.value })} />
            </Field>
            <Field label="Admission Date">
              <Input type="date" value={form.admissionDate} onChange={(e) => setForm({ ...form, admissionDate: e.target.value })} />
            </Field>
            <Field label="Student Photograph" hint="PNG, JPEG or WEBP up to 2 MB">
              <div className="flex items-center gap-3">
                {form.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.photoUrl} alt="Student" className="h-12 w-12 rounded-lg border border-line object-cover" />
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handlePhoto(e.target.files?.[0])}
                  className="w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
              </div>
            </Field>
            <Field label="Residential Address" className="sm:col-span-2">
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete student record"
        message={
          deleteTarget
            ? `This will archive ${deleteTarget.fullName} (${deleteTarget.rollNo}). Fee, challan and result history is preserved and the roll number will never be reused.`
            : ""
        }
        confirmLabel="Delete student"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
