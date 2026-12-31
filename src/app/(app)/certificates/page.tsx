"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Award, Printer, ShieldCheck } from "lucide-react";
import { Button, Card, Field, Input, Select, Spinner, api, useToast } from "@/components/ui";
import { formatDate } from "@/lib/utils";

type StudentItem = {
  id: number;
  rollNo: string;
  fullName: string;
  fatherName: string;
  className: string | null;
  sectionName: string | null;
};

const CERT_TYPES = [
  "Admission Certificate",
  "Character Certificate",
  "School Leaving Certificate",
  "Transfer Certificate",
  "Academic Achievement Certificate",
  "General School Certificate",
];

export default function CertificatesPage() {
  const toast = useToast();
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentId, setStudentId] = useState("");
  const [certType, setCertType] = useState(CERT_TYPES[1]!);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState("He/She bears a good moral character and has been regular in studies.");
  const [certNo, setCertNo] = useState("CERT-2026-001");

  useEffect(() => {
    const id = setTimeout(() => {
      api<{ students: StudentItem[] }>("/api/students?all=1")
        .then((res) => {
          const list = res.students ?? [];
          setStudents(list);
          if (list[0]) setStudentId(String(list[0].id));
        })
        .catch((err) => toast.error(err instanceof Error ? err.message : "Unable to load students"))
        .finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const student = students.find((s) => String(s.id) === studentId) ?? null;

  if (loading) return <Spinner label="Loading certificate generator..." />;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-navy">
            <Award className="h-5 w-5 text-gold" /> Digital Certificate Generator
          </h2>
          <p className="text-xs text-slate-500">
            Generate, verify, and print official school-branded certificates offline
          </p>
        </div>
        <Button variant="primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print Certificate
        </Button>
      </div>

      <div className="no-print">
        <Card title="Certificate Settings" subtitle="Choose certificate type, student, and issue details">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Certificate Type">
              <Select value={certType} onChange={(e) => setCertType(e.target.value)}>
                {CERT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Student">
              <Select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                {students.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.fullName} ({s.rollNo})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Certificate No">
              <Input value={certNo} onChange={(e) => setCertNo(e.target.value)} />
            </Field>
            <Field label="Issue Date">
              <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </Field>
            <Field label="Certificate Statement / Remarks" className="sm:col-span-2 lg:col-span-4">
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </Field>
          </div>
        </Card>
      </div>

      {student && (
        <article className="print-area card-shadow mx-auto max-w-4xl overflow-hidden rounded-2xl border-4 border-[#011658] bg-white p-8 sm:p-12">
          <div className="border-2 border-gold/80 p-6 sm:p-10">
            <div className="flex flex-col items-center text-center">
              <Image
                src="/branding/school-logo.png"
                alt="School crest"
                width={96}
                height={96}
                className="h-24 w-24 object-contain"
              />
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#011658] sm:text-3xl">
                SMART GRAMMAR SCHOOL
              </h1>
              <p className="text-sm font-bold tracking-[0.2em] text-warn uppercase">Sub Campus Shapuk • SGST</p>
              <div className="mt-5 rounded-full bg-[#011658] px-6 py-2 text-sm font-bold tracking-wider text-gold uppercase">
                {certType}
              </div>
            </div>

            <div className="mt-8 space-y-4 text-center text-base leading-relaxed text-ink">
              <p>
                This is to certify that <strong className="text-[#011658] underline">{student.fullName}</strong>, son/daughter of{" "}
                <strong className="text-[#011658]">{student.fatherName}</strong>, bearing Roll Number{" "}
                <strong className="font-mono text-[#011658]">{student.rollNo}</strong>, is/was a bonafide student of{" "}
                <strong>
                  {student.className ?? "—"} {student.sectionName ? `(${student.sectionName})` : ""}
                </strong>{" "}
                at Smart Grammar School Sub Campus Shapuk.
              </p>
              <p className="text-slate-600">{remarks}</p>
            </div>

            <div className="mt-12 flex flex-wrap items-end justify-between gap-6 border-t border-line pt-6 text-xs text-slate-600">
              <div>
                <p className="flex items-center gap-1 font-semibold text-navy">
                  <ShieldCheck className="h-4 w-4 text-gold" /> Verification ID: {certNo}
                </p>
                <p className="mt-1">Issue Date: {formatDate(issueDate)}</p>
              </div>
              <div className="text-center">
                <div className="mb-1 h-10 w-44 border-b-2 border-[#011658]" />
                <p className="font-bold text-[#011658]">Principal Signature</p>
                <p className="text-[10px] text-slate-500">Smart Grammar School Sub Campus Shapuk</p>
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
