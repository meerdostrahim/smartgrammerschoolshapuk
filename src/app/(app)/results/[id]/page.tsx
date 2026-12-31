"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { Badge, Button, EmptyState, Spinner, StatusBadge, api, useToast } from "@/components/ui";
import { formatDate, type GradingRule } from "@/lib/utils";

type ResultDetail = {
  id: number;
  examName: string;
  examDate: string | null;
  sessionName: string | null;
  studentName: string;
  rollNo: string;
  fatherName: string;
  className: string | null;
  sectionName: string | null;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  status: string;
  remarks: string | null;
  subjects: { id: number; subjectName: string; totalMarks: number; obtainedMarks: number; grade: string | null }[];
};

export default function ResultCardPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const [result, setResult] = useState<ResultDetail | null>(null);
  const [school, setSchool] = useState({ name: "Smart Grammar School Sub Campus Shapuk", logoUrl: "/branding/school-logo.png", address: "" });
  const [grading, setGrading] = useState<GradingRule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<{ result: ResultDetail }>(`/api/results/${params.id}`),
      api<{ school: { name: string; logoUrl: string; address: string }; grading: GradingRule[] }>("/api/meta"),
    ])
      .then(([res, meta]) => {
        setResult(res.result);
        setSchool({ name: meta.school.name, logoUrl: meta.school.logoUrl, address: meta.school.address });
        setGrading(meta.grading ?? []);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Unable to load the result card"))
      .finally(() => setLoading(false));
  }, [params.id, toast]);

  if (loading) return <Spinner label="Preparing result card..." />;
  if (!result) return <EmptyState title="Result not found" message="The requested result could not be loaded." />;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href="/results" className="inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to results
        </Link>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print result card
          </Button>
          <a
            href={`/api/results/${result.id}/pdf`}
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-2"
          >
            <Download className="h-4 w-4" /> Download PDF
          </a>
        </div>
      </div>

      <article className="print-area card-shadow mx-auto max-w-4xl overflow-hidden rounded-2xl border border-line bg-white">
        <header
          className="flex flex-wrap items-center gap-4 bg-[#011658] px-6 py-5 text-white"
          style={{
            backgroundColor: "#011658",
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          <div className="grid h-20 w-20 place-items-center rounded-xl bg-white p-1.5">
            <Image src={school.logoUrl} alt="School crest" width={72} height={72} className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold">{school.name}</h1>
            <p className="text-xs text-white/70">{school.address}</p>
            <p className="mt-1 text-xs font-semibold tracking-wide text-gold uppercase">
              Student Result Card / Statement of Marks
            </p>
          </div>
          <div className="ml-auto text-right text-xs text-white/80">
            <p className="font-semibold text-white">{result.examName}</p>
            <p>Session: {result.sessionName ?? "—"}</p>
            <p>Exam date: {formatDate(result.examDate)}</p>
          </div>
        </header>

        <div className="grid gap-4 border-b border-line px-6 py-5 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Student Name" value={result.studentName} />
          <Info label="Roll Number" value={result.rollNo} />
          <Info label="Father Name" value={result.fatherName} />
          <Info label="Class / Section" value={`${result.className ?? "—"} ${result.sectionName ? `/ ${result.sectionName}` : ""}`} />
          <Info label="Examination" value={result.examName} />
          <Info label="Academic Session" value={result.sessionName ?? "—"} />
        </div>

        <div className="overflow-x-auto px-6 py-5">
          <table className="min-w-full overflow-hidden rounded-xl border border-line">
            <thead
              className="bg-[#011658]"
              style={{
                backgroundColor: "#011658",
                WebkitPrintColorAdjust: "exact",
                printColorAdjust: "exact",
              }}
            >
              <tr>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold tracking-wider text-white uppercase">Subject</th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold tracking-wider text-white uppercase">Total Marks</th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold tracking-wider text-white uppercase">Obtained</th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold tracking-wider text-white uppercase">%</th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold tracking-wider text-white uppercase">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {result.subjects.map((subject) => (
                <tr key={subject.id}>
                  <td className="px-4 py-2.5 font-medium text-navy">{subject.subjectName}</td>
                  <td className="px-4 py-2.5 text-center">{subject.totalMarks}</td>
                  <td className="px-4 py-2.5 text-center">{subject.obtainedMarks}</td>
                  <td className="px-4 py-2.5 text-center">
                    {subject.totalMarks > 0 ? ((subject.obtainedMarks / subject.totalMarks) * 100).toFixed(1) : "0.0"}
                  </td>
                  <td className="px-4 py-2.5 text-center font-semibold">{subject.grade ?? "—"}</td>
                </tr>
              ))}
              <tr className="bg-mist font-semibold">
                <td className="px-4 py-2.5 text-navy">Grand Total</td>
                <td className="px-4 py-2.5 text-center">{result.totalMarks}</td>
                <td className="px-4 py-2.5 text-center">{result.obtainedMarks}</td>
                <td className="px-4 py-2.5 text-center">{Number(result.percentage).toFixed(2)}%</td>
                <td className="px-4 py-2.5 text-center">{result.grade}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 px-6 pb-5 sm:grid-cols-4">
          <SummaryBox label="Total Marks" value={String(result.totalMarks)} />
          <SummaryBox label="Obtained Marks" value={String(result.obtainedMarks)} />
          <SummaryBox label="Percentage" value={`${Number(result.percentage).toFixed(2)}%`} />
          <div className="rounded-xl border border-line bg-mist px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Result</p>
            <div className="mt-1.5">
              <StatusBadge status={result.status} />
            </div>
          </div>
        </div>

        <div className="border-t border-line px-6 py-4 text-xs text-slate-500">
          <p className="font-semibold text-navy">Grading Scale</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {grading
              .slice()
              .sort((a, b) => b.minPercentage - a.minPercentage)
              .map((rule) => (
                <Badge key={rule.grade} tone="navy">
                  {rule.grade}: {rule.minPercentage}% – {rule.maxPercentage}%
                </Badge>
              ))}
          </div>
          <p className="mt-3">Remarks: {result.remarks || "—"}</p>
        </div>

        <div className="flex justify-between gap-6 border-t border-line px-6 py-8 text-xs text-slate-500">
          <div className="w-40 border-t border-slate-300 pt-2 text-center">Class Teacher</div>
          <div className="w-40 border-t border-slate-300 pt-2 text-center">Principal</div>
        </div>
      </article>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-mist px-4 py-3">
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <p className="mt-1 text-lg font-semibold text-navy">{value}</p>
    </div>
  );
}
