"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Building2, CalendarRange, GraduationCap, Plus, Save, Scale, Trash2, Wallet } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  StatusBadge,
  Tabs,
  api,
  useToast,
} from "@/components/ui";
import { formatDate, type GradingRule } from "@/lib/utils";

type SettingsData = {
  school: {
    name: string;
    shortName: string;
    address: string;
    phone: string;
    email: string;
    motto: string;
    logoUrl: string;
    feeCategories?: string[];
  };
  grading: GradingRule[];
  classes: { id: number; name: string; studentCount: number; monthlyFee?: number }[];
  sections: { id: number; classId: number; name: string }[];
  sessions: { id: number; name: string; startDate: string | null; endDate: string | null; isActive: boolean }[];
};

type GradeRow = { grade: string; minPercentage: string; maxPercentage: string; remarks: string };

export default function SettingsPage() {
  const toast = useToast();
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [school, setSchool] = useState({
    name: "",
    shortName: "",
    address: "",
    phone: "",
    email: "",
    motto: "",
    logoUrl: "",
  });
  const [grades, setGrades] = useState<GradeRow[]>([]);
  const [newClass, setNewClass] = useState("");
  const [newSection, setNewSection] = useState({ classId: "", name: "" });
  const [newSession, setNewSession] = useState({ name: "", startDate: "", endDate: "" });
  const [feeCategories, setFeeCategories] = useState("");
  const [classFees, setClassFees] = useState<Record<number, string>>({});
  const [activeTab, setActiveTab] = useState("profile");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<SettingsData>("/api/settings");
      setData(res);
      setSchool({
        name: res.school.name,
        shortName: res.school.shortName,
        address: res.school.address,
        phone: res.school.phone,
        email: res.school.email,
        motto: res.school.motto,
        logoUrl: res.school.logoUrl,
      });
      setGrades(
        (res.grading ?? []).map((g) => ({
          grade: g.grade,
          minPercentage: String(g.minPercentage),
          maxPercentage: String(g.maxPercentage),
          remarks: g.remarks ?? "",
        })),
      );
      setFeeCategories((res.school.feeCategories ?? []).join(", "));
      const feeMap: Record<number, string> = {};
      for (const c of res.classes) feeMap[c.id] = String(c.monthlyFee ?? 2500);
      setClassFees(feeMap);
      setNewSection((prev) => ({ ...prev, classId: prev.classId || (res.classes[0] ? String(res.classes[0].id) : "") }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load settings");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function put(body: Record<string, unknown>, successMessage: string) {
    setSaving(true);
    try {
      await api("/api/settings", { method: "PUT", json: body });
      toast.success(successMessage);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to save changes");
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      toast.error("The logo must be a PNG, JPEG or WEBP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("The logo file must be smaller than 2 MB.");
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
      setSchool((prev) => ({ ...prev, logoUrl: res.upload.url }));
      toast.success("Logo uploaded. Save the school profile to apply it everywhere.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    }
  }

  if (loading) return <Spinner label="Loading system settings..." />;
  if (!data) return <EmptyState title="Settings unavailable" message="Please refresh the page to try again." />;

  return (
    <div className="space-y-5">
      <Tabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "profile", label: "School Profile", icon: <Building2 className="h-4 w-4" /> },
          { key: "fees", label: "Class Fee Structure", icon: <Wallet className="h-4 w-4" /> },
          { key: "classes", label: "Classes & Sections", icon: <GraduationCap className="h-4 w-4" /> },
          { key: "grading", label: "Grading Rules", icon: <Scale className="h-4 w-4" /> },
          { key: "sessions", label: "Academic Sessions", icon: <CalendarRange className="h-4 w-4" /> },
        ]}
      />
      <div className={activeTab === "profile" || activeTab === "grading" ? "grid gap-5 xl:grid-cols-1" : "grid gap-5"}>
        {activeTab === "profile" && (
        <Card title="School Profile" subtitle="Official branding used across the portal, PDFs and printouts">
          <div className="flex flex-wrap items-center gap-5">
            <div className="grid h-24 w-24 place-items-center rounded-2xl border border-line bg-white p-2">
              <Image
                src={school.logoUrl || "/branding/school-logo.png"}
                alt="School crest"
                width={80}
                height={80}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-56 flex-1">
              <Field label="School Logo" hint="PNG, JPEG or WEBP up to 2 MB — replaces the crest everywhere">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => uploadLogo(e.target.files?.[0])}
                  className="w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
              </Field>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="School Name" className="sm:col-span-2">
              <Input value={school.name} onChange={(e) => setSchool({ ...school, name: e.target.value })} />
            </Field>
            <Field label="Short Name">
              <Input value={school.shortName} onChange={(e) => setSchool({ ...school, shortName: e.target.value })} />
            </Field>
            <Field label="Contact Number">
              <Input value={school.phone} onChange={(e) => setSchool({ ...school, phone: e.target.value })} />
            </Field>
            <Field label="Email Address">
              <Input value={school.email} onChange={(e) => setSchool({ ...school, email: e.target.value })} />
            </Field>
            <Field label="Motto">
              <Input value={school.motto} onChange={(e) => setSchool({ ...school, motto: e.target.value })} />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Input value={school.address} onChange={(e) => setSchool({ ...school, address: e.target.value })} />
            </Field>
            <Field label="Fee Categories" hint="Comma separated" className="sm:col-span-2">
              <Input value={feeCategories} onChange={(e) => setFeeCategories(e.target.value)} />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              loading={saving}
              onClick={() =>
                put(
                  {
                    school: {
                      ...school,
                      feeCategories: feeCategories
                        .split(",")
                        .map((c) => c.trim())
                        .filter(Boolean),
                    },
                  },
                  "School profile saved.",
                )
              }
            >
              <Save className="h-4 w-4" /> Save school profile
            </Button>
          </div>
        </Card>
        )}

        {activeTab === "grading" && (
        <Card title="Grading Rules" subtitle="Used to calculate grades for every result card">
          <div className="space-y-2">
            {grades.map((grade, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-[0.8fr_1fr_1fr_1.4fr_auto]">
                <Input
                  placeholder="Grade"
                  value={grade.grade}
                  onChange={(e) => setGrades((prev) => prev.map((g, i) => (i === index ? { ...g, grade: e.target.value } : g)))}
                />
                <Input
                  type="number"
                  placeholder="Min %"
                  value={grade.minPercentage}
                  onChange={(e) =>
                    setGrades((prev) => prev.map((g, i) => (i === index ? { ...g, minPercentage: e.target.value } : g)))
                  }
                />
                <Input
                  type="number"
                  placeholder="Max %"
                  value={grade.maxPercentage}
                  onChange={(e) =>
                    setGrades((prev) => prev.map((g, i) => (i === index ? { ...g, maxPercentage: e.target.value } : g)))
                  }
                />
                <Input
                  placeholder="Remarks"
                  value={grade.remarks}
                  onChange={(e) => setGrades((prev) => prev.map((g, i) => (i === index ? { ...g, remarks: e.target.value } : g)))}
                />
                <button
                  type="button"
                  onClick={() => setGrades((prev) => prev.filter((_, i) => i !== index))}
                  className="grid place-items-center rounded-xl border border-line px-2 text-red-500 transition hover:bg-red-50"
                  title="Remove grade band"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setGrades((prev) => [...prev, { grade: "", minPercentage: "0", maxPercentage: "0", remarks: "" }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add grade band
            </Button>
            <Button
              loading={saving}
              onClick={() =>
                put(
                  {
                    grading: grades.map((g) => ({
                      grade: g.grade,
                      minPercentage: Number(g.minPercentage),
                      maxPercentage: Number(g.maxPercentage),
                      remarks: g.remarks || null,
                    })),
                  },
                  "Grading rules updated.",
                )
              }
            >
              <Scale className="h-4 w-4" /> Save grading rules
            </Button>
          </div>
        </Card>
        )}
      </div>

      <div className={activeTab === "classes" ? "grid gap-5 xl:grid-cols-2" : "grid gap-5"}>
        {activeTab === "classes" && (
        <>
        <Card title="Classes" subtitle="Classes available across the school">
          <div className="mb-3 flex gap-2">
            <Input
              placeholder="New class name"
              value={newClass}
              onChange={(e) => setNewClass(e.target.value)}
            />
            <Button
              loading={saving}
              onClick={() => {
                if (!newClass.trim()) return;
                put({ addClass: { name: newClass.trim() } }, "Class added.").then(() => setNewClass(""));
              }}
            >
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
          <ul className="divide-y divide-line">
            {data.classes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="flex items-center gap-2 font-medium text-navy">
                  <GraduationCap className="h-4 w-4" /> {c.name}
                </span>
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  {c.studentCount} student{c.studentCount === 1 ? "" : "s"}
                  <button
                    type="button"
                    onClick={() => put({ deleteClassId: c.id }, "Class deleted.")}
                    className="rounded-lg border border-red-200 p-1 text-red-600 transition hover:bg-red-50"
                    title="Delete class"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Sections" subtitle="Sections assigned to each class">
          <div className="mb-3 space-y-2">
            <Select value={newSection.classId} onChange={(e) => setNewSection({ ...newSection, classId: e.target.value })}>
              {data.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Input
                placeholder="Section name"
                value={newSection.name}
                onChange={(e) => setNewSection({ ...newSection, name: e.target.value })}
              />
              <Button
                loading={saving}
                onClick={() => {
                  if (!newSection.classId || !newSection.name.trim()) return;
                  put(
                    { addSection: { classId: Number(newSection.classId), name: newSection.name.trim() } },
                    "Section added.",
                  ).then(() => setNewSection({ ...newSection, name: "" }));
                }}
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </div>
          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {data.classes.map((c) => {
              const classSections = data.sections.filter((s) => s.classId === c.id);
              if (!classSections.length) return null;
              return (
                <li key={c.id} className="rounded-xl border border-line p-2.5">
                  <p className="text-xs font-semibold tracking-wide text-navy uppercase">{c.name}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {classSections.map((section) => (
                      <span
                        key={section.id}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-mist px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                      >
                        {section.name}
                        <button
                          type="button"
                          onClick={() => put({ deleteSectionId: section.id }, "Section deleted.")}
                          className="text-red-500 transition hover:text-red-700"
                          title="Delete section"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        </>
        )}

        {activeTab === "fees" && (
        <Card
          title="Class Fee Structure"
          subtitle="Super Admin: set the default monthly tuition fee for every class"
          actions={
            <Button
              size="sm"
              loading={saving}
              onClick={() =>
                put(
                  {
                    classFees: data.classes.map((c) => ({
                      id: c.id,
                      monthlyFee: Number(classFees[c.id] ?? c.monthlyFee ?? 2500),
                    })),
                  },
                  "Class fee structure saved.",
                )
              }
            >
              <Save className="h-4 w-4" /> Save Class Fees
            </Button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.classes.map((c) => (
              <div key={c.id} className="rounded-xl border border-line bg-mist/60 p-3">
                <p className="text-xs font-bold text-navy">{c.name}</p>
                <p className="mb-1.5 text-[10px] text-slate-500">{c.studentCount} student(s)</p>
                <Input
                  type="number"
                  min={0}
                  value={classFees[c.id] ?? String(c.monthlyFee ?? 2500)}
                  onChange={(e) => setClassFees((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Monthly fee (Rs)"
                />
              </div>
            ))}
          </div>
        </Card>
        )}

        {activeTab === "sessions" && (
        <Card title="Academic Sessions" subtitle="Session used for fees, results and timetables">
          <div className="mb-3 space-y-2">
            <Input
              placeholder="e.g. 2026-2027"
              value={newSession.name}
              onChange={(e) => setNewSession({ ...newSession, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={newSession.startDate} onChange={(e) => setNewSession({ ...newSession, startDate: e.target.value })} />
              <Input type="date" value={newSession.endDate} onChange={(e) => setNewSession({ ...newSession, endDate: e.target.value })} />
            </div>
            <Button
              className="w-full"
              loading={saving}
              onClick={() => {
                if (!newSession.name.trim()) return;
                put(
                  {
                    addSession: {
                      name: newSession.name.trim(),
                      startDate: newSession.startDate || null,
                      endDate: newSession.endDate || null,
                      isActive: false,
                    },
                  },
                  "Academic session added.",
                ).then(() => setNewSession({ name: "", startDate: "", endDate: "" }));
              }}
            >
              <Plus className="h-4 w-4" /> Add session
            </Button>
          </div>
          <ul className="divide-y divide-line">
            {data.sessions.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <span className="flex items-center gap-2 font-medium text-navy">
                    <CalendarRange className="h-4 w-4" /> {session.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    {formatDate(session.startDate)} – {formatDate(session.endDate)}
                  </span>
                </span>
                {session.isActive ? (
                  <StatusBadge status="Active" />
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => put({ activateSessionId: session.id }, "Session activated.")}>
                    Activate
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
        )}
      </div>

      {activeTab === "fees" && (
      <Card title="Financial Snapshot" subtitle="Current fee configuration totals">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-mist px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Fee categories</p>
            <p className="mt-1 text-sm font-medium text-navy">{(data.school.feeCategories ?? []).length || 0} configured</p>
          </div>
          <div className="rounded-xl border border-line bg-mist px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Short name</p>
            <p className="mt-1 flex items-center gap-2 text-sm font-medium text-navy">
              <Building2 className="h-4 w-4" /> {school.shortName}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-mist px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Registered students</p>
            <p className="mt-1 text-sm font-medium text-navy">
              {data.classes.reduce((sum, c) => sum + c.studentCount, 0)} students across {data.classes.length} classes
            </p>
          </div>
        </div>
      </Card>
      )}
    </div>
  );
}
