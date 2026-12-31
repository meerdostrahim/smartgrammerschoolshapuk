"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download, FileSpreadsheet, Printer } from "lucide-react";
import { Button, EmptyState, Field, Input, Select, Spinner, api, useToast } from "@/components/ui";

type ReportPayload = {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number)[][];
  summary: string[];
};

const REPORT_TYPES: { key: string; label: string; filters: string[] }[] = [
  { key: "students", label: "Student Registration Report", filters: ["from", "to", "class"] },
  { key: "class_students", label: "Class-wise Student Report", filters: ["class"] },
  { key: "admissions", label: "Admission Report", filters: ["from", "to", "class"] },
  { key: "fee_collection", label: "Monthly Fee Collection Report", filters: [] },
  { key: "pending_fees", label: "Pending Fee Report", filters: ["class", "from", "to"] },
  { key: "challans", label: "Challan Report", filters: ["class", "from", "to"] },
  { key: "results", label: "Examination Result Report", filters: ["class", "session", "exam"] },
  { key: "class_performance", label: "Class Performance Report", filters: ["class"] },
  { key: "timetable", label: "Timetable Report", filters: [] },
];

export default function ReportsPage() {
  const toast = useToast();
  const [type, setType] = useState<string>("students");
  const [filters, setFilters] = useState({ from: "", to: "", classId: "", sessionId: "", examName: "" });
  const [meta, setMeta] = useState<{
    classes: { id: number; name: string }[];
    sessions: { id: number; name: string }[];
  } | null>(null);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<{ classes: { id: number; name: string }[]; sessions: { id: number; name: string }[] }>("/api/meta")
      .then(setMeta)
      .catch(() => undefined);
  }, []);

  const activeFilters = REPORT_TYPES.find((r) => r.key === type)?.filters ?? [];

  function buildQuery(format: string): string {
    const params = new URLSearchParams({ type, format });
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.classId) params.set("classId", filters.classId);
    if (filters.sessionId) params.set("sessionId", filters.sessionId);
    if (filters.examName) params.set("examName", filters.examName);
    return params.toString();
  }

  async function preview() {
    setLoading(true);
    try {
      const res = await api<{ report: ReportPayload }>(`/api/reports?${buildQuery("json")}`);
      setReport(res.report);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to generate the report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = setTimeout(() => {
      void preview();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  return (
    <div className="space-y-5">
      <div className="no-print card-shadow rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Report type" className="min-w-60">
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              {REPORT_TYPES.map((reportType) => (
                <option key={reportType.key} value={reportType.key}>
                  {reportType.label}
                </option>
              ))}
            </Select>
          </Field>
          {activeFilters.includes("from") && (
            <Field label="From date">
              <Input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
            </Field>
          )}
          {activeFilters.includes("to") && (
            <Field label="To date">
              <Input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
            </Field>
          )}
          {activeFilters.includes("class") && (
            <Field label="Class">
              <Select value={filters.classId} onChange={(e) => setFilters({ ...filters, classId: e.target.value })} className="min-w-32">
                <option value="">All classes</option>
                {(meta?.classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {activeFilters.includes("session") && (
            <Field label="Academic session">
              <Select
                value={filters.sessionId}
                onChange={(e) => setFilters({ ...filters, sessionId: e.target.value })}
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
          )}
          {activeFilters.includes("exam") && (
            <Field label="Examination">
              <Input
                value={filters.examName}
                onChange={(e) => setFilters({ ...filters, examName: e.target.value })}
                placeholder="All examinations"
              />
            </Field>
          )}

          <div className="ml-auto flex flex-wrap gap-2">
            <Button onClick={preview} loading={loading}>
              <BarChart3 className="h-4 w-4" /> Generate
            </Button>
            <a
              href={`/api/reports?${buildQuery("pdf")}`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-mist"
            >
              <Download className="h-4 w-4" /> Export PDF
            </a>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </Button>
          </div>
        </div>
      </div>

      {loading ? (
        <Spinner label="Generating report..." />
      ) : !report ? (
        <div className="card-shadow rounded-2xl border border-line bg-white">
          <EmptyState
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title="No report generated"
            message="Choose a report type and filters, then press Generate."
          />
        </div>
      ) : (
        <div className="print-area card-shadow overflow-hidden rounded-2xl border border-line bg-white">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-navy">{report.title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{report.subtitle}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-navy">
                <tr>
                  {report.columns.map((column) => (
                    <th key={column} className="px-4 py-3 text-left text-[11px] font-semibold tracking-wider whitespace-nowrap text-white uppercase">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.columns.length} className="px-4 py-10 text-center text-sm text-slate-500">
                      No records found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, index) => (
                    <tr key={index} className={index % 2 === 1 ? "bg-mist/50" : ""}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-2.5 text-sm whitespace-nowrap text-ink">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-mist/60 px-5 py-3">
            {report.summary.map((line) => (
              <p key={line} className="text-sm font-semibold text-navy">
                {line}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
