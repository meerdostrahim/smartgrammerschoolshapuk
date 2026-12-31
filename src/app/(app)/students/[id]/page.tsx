"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, FileText, Mail, Phone, UserRound } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  StatusBadge,
  api,
  useToast,
} from "@/components/ui";
import { formatDate, money } from "@/lib/utils";

type StudentDetail = {
  student: {
    id: number;
    rollNo: string;
    fullName: string;
    fatherName: string;
    cnic: string | null;
    dateOfBirth: string | null;
    gender: string;
    classId: number | null;
    sectionId: number | null;
    className: string | null;
    sectionName: string | null;
    address: string | null;
    contactNumber: string | null;
    guardianContact: string | null;
    photoUrl: string | null;
    admissionDate: string | null;
    status: string;
  };
  fees: { id: number; feeMonth: string; totalAmount: number; paidAmount: number; paymentStatus: string; dueDate: string | null }[];
  challans: { id: number; challanNo: string; totalAmount: number; status: string; issueDate: string }[];
  results: { id: number; examName: string; percentage: number; grade: string; status: string; examDate: string | null }[];
  admission: { reference: string; status: string } | null;
};

export default function StudentProfilePage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const [data, setData] = useState<StudentDetail | null>(null);
  const [meta, setMeta] = useState<{ classes: { id: number; name: string }[]; sections: { id: number; classId: number; name: string }[] } | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [form, setForm] = useState({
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
    admissionDate: "",
    status: "Active",
  });

  const load = useCallback(async () => {
    try {
      const res = await api<StudentDetail>(`/api/students/${params.id}`);
      setData(res);
      setForm({
        fullName: res.student.fullName,
        fatherName: res.student.fatherName,
        cnic: res.student.cnic ?? "",
        dateOfBirth: res.student.dateOfBirth ?? "",
        gender: res.student.gender,
        classId: res.student.classId ? String(res.student.classId) : "",
        sectionId: res.student.sectionId ? String(res.student.sectionId) : "",
        address: res.student.address ?? "",
        contactNumber: res.student.contactNumber ?? "",
        guardianContact: res.student.guardianContact ?? "",
        admissionDate: res.student.admissionDate ?? "",
        status: res.student.status,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load student profile");
    } finally {
      setLoading(false);
    }
  }, [params.id, toast]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    api<{ classes: { id: number; name: string }[]; sections: { id: number; classId: number; name: string }[] }>("/api/meta")
      .then(setMeta)
      .catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
    return () => clearTimeout(id);
  }, [load]);

  async function save() {
    setSaving(true);
    setEditError(null);
    try {
      await api(`/api/students/${params.id}`, {
        method: "PATCH",
        json: {
          fullName: form.fullName,
          fatherName: form.fatherName,
          cnic: form.cnic,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          classId: Number(form.classId),
          sectionId: form.sectionId ? Number(form.sectionId) : null,
          address: form.address,
          contactNumber: form.contactNumber,
          guardianContact: form.guardianContact,
          admissionDate: form.admissionDate,
          status: form.status,
        },
      });
      toast.success("Student record updated.");
      setEditOpen(false);
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Unable to update the student.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Spinner label="Loading student profile..." />;
  if (!data) return <EmptyState title="Student not found" message="The requested student record could not be loaded." />;

  const student = data.student;
  const canEdit = permissions.includes("students.edit");
  const sections = (meta?.sections ?? []).filter((s) => s.classId === Number(form.classId));

  return (
    <div className="space-y-5">
      <Link href="/students" className="inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to students
      </Link>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start gap-5">
            {student.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={student.photoUrl}
                alt={student.fullName}
                className="h-24 w-24 rounded-2xl border border-line object-cover"
              />
            ) : (
              <div className="grid h-24 w-24 place-items-center rounded-2xl bg-navy/8 text-navy">
                <UserRound className="h-9 w-9" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold text-navy">{student.fullName}</h2>
                <StatusBadge status={student.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Roll No <span className="font-semibold text-navy">{student.rollNo}</span> • {student.className ?? "—"}
                {student.sectionName ? ` / ${student.sectionName}` : ""}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Info label="Father's Name" value={student.fatherName} />
                <Info label="CNIC / B-Form" value={student.cnic ?? "—"} />
                <Info label="Date of Birth" value={formatDate(student.dateOfBirth)} />
                <Info label="Gender" value={student.gender} />
                <Info label="Admission Date" value={formatDate(student.admissionDate)} />
                <Info label="Guardian Contact" value={student.guardianContact ?? "—"} />
                <Info label="Address" value={student.address ?? "—"} />
                <Info label="Contact Number" value={student.contactNumber ?? "—"} />
              </div>
            </div>
            {canEdit && (
              <Button variant="secondary" onClick={() => setEditOpen((v) => !v)}>
                {editOpen ? "Close editor" : "Edit profile"}
              </Button>
            )}
          </div>

          {editOpen && canEdit && (
            <div className="mt-5 border-t border-line pt-5">
              {editError && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{editError}</div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full Name">
                  <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                </Field>
                <Field label="Father's Name">
                  <Input value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
                </Field>
                <Field label="CNIC / B-Form">
                  <Input value={form.cnic} onChange={(e) => setForm({ ...form, cnic: e.target.value })} />
                </Field>
                <Field label="Date of Birth">
                  <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
                </Field>
                <Field label="Class">
                  <Select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: "" })}>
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
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Contact Number">
                  <Input value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
                </Field>
                <Field label="Guardian Contact">
                  <Input value={form.guardianContact} onChange={(e) => setForm({ ...form, guardianContact: e.target.value })} />
                </Field>
                <Field label="Address" className="sm:col-span-2">
                  <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </Field>
                <Field label="Status">
                  <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {["Active", "Inactive", "Graduated", "Left"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button onClick={save} loading={saving}>
                  Save changes
                </Button>
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card title="Quick Reference">
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-3 text-slate-600">
                <Phone className="h-4 w-4 text-navy" /> {student.contactNumber ?? "No contact number"}
              </li>
              <li className="flex items-center gap-3 text-slate-600">
                <Mail className="h-4 w-4 text-navy" /> Guardian: {student.guardianContact ?? "—"}
              </li>
              <li className="flex items-center gap-3 text-slate-600">
                <FileText className="h-4 w-4 text-navy" />
                {data.admission ? (
                  <span>
                    Admission {data.admission.reference} <StatusBadge status={data.admission.status} />
                  </span>
                ) : (
                  "Direct registration (no admission form)"
                )}
              </li>
            </ul>
          </Card>

          <Card title="Fee Summary">
            {data.fees.length === 0 ? (
              <p className="text-sm text-slate-500">No fee records yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {data.fees.slice(0, 6).map((fee) => (
                  <li key={fee.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium text-navy">{fee.feeMonth}</p>
                      <p className="text-xs text-slate-500">
                        {money(fee.paidAmount)} of {money(fee.totalAmount)} • due {formatDate(fee.dueDate)}
                      </p>
                    </div>
                    <StatusBadge status={fee.paymentStatus} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Fee Challans">
          {data.challans.length === 0 ? (
            <EmptyState title="No challans" message="Generated challans for this student will appear here." />
          ) : (
            <ul className="divide-y divide-line text-sm">
              {data.challans.map((challan) => (
                <li key={challan.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold text-navy">{challan.challanNo}</p>
                    <p className="text-xs text-slate-500">
                      {money(challan.totalAmount)} • issued {formatDate(challan.issueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={challan.status} />
                    <a
                      href={`/api/challans/${challan.id}/pdf`}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs font-semibold text-navy hover:bg-mist"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Examination Results">
          {data.results.length === 0 ? (
            <EmptyState title="No results" message="Examination results for this student will appear here." />
          ) : (
            <ul className="divide-y divide-line text-sm">
              {data.results.map((result) => (
                <li key={result.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <Link href={`/results/${result.id}`} className="font-semibold text-navy hover:underline">
                      {result.examName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {formatDate(result.examDate)} • {Number(result.percentage).toFixed(1)}% • Grade {result.grade}
                    </p>
                  </div>
                  <StatusBadge status={result.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <p className="mt-0.5 text-sm text-ink">{value}</p>
    </div>
  );
}
