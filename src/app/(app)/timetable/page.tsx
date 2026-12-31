"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, Plus, Printer, Save, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  TableShell,
  Tabs,
  api,
  tdClass,
  thClass,
  useToast,
} from "@/components/ui";
import { ALL_DAYS } from "@/lib/utils";

type Period = {
  id: number;
  sequence: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  breakType: string | null;
  periodNumber: number | null;
};

type Subject = {
  id: number;
  classId: number;
  name: string;
  weeklyPeriods: number;
  maxPerDay: number;
  isActive: boolean;
  className?: string | null;
};

type Timetable = {
  id: number;
  classId: number;
  name: string;
  status: string;
  warnings: string[];
  generatedAt: string;
  sessionName?: string | null;
};

type GridData = {
  timetable: Timetable | null;
  periods: Period[];
  days: string[];
  subjects: Subject[];
  entries: { day: string; periodId: number; subjectId: number | null; label: string | null }[];
  summary: { id: number; name: string; required: number; scheduled: number; maxPerDay: number }[];
};

type BreakRow = { afterPeriod: string; label: string; minutes: string; type: string };

export default function TimetablePage() {
  const toast = useToast();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [meta, setMeta] = useState<{ classes: { id: number; name: string }[]; activeSessionId: number | null } | null>(null);
  const [tab, setTab] = useState("timetable");

  const [classId, setClassId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [grid, setGrid] = useState<GridData | null>(null);
  const [cells, setCells] = useState<Record<string, number | null>>({});
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteTimetable, setDeleteTimetable] = useState(false);

  const [setting, setSetting] = useState({
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    periodsPerDay: "6",
    periodStartTime: "08:00",
    periodMinutes: "40",
  });
  const [breaks, setBreaks] = useState<BreakRow[]>([
    { afterPeriod: "3", label: "Break", minutes: "20", type: "break" },
  ]);
  const [periodPreview, setPeriodPreview] = useState<Period[]>([]);
  const [setupLoaded, setSetupLoaded] = useState(false);

  const [subjectClass, setSubjectClass] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [newSubject, setNewSubject] = useState({ name: "", weeklyPeriods: "4", maxPerDay: "1" });
  const [editing, setEditing] = useState<Record<number, { weeklyPeriods: string; maxPerDay: string }>>({});

  const can = (perm: string) => permissions.includes(perm);

  useEffect(() => {
    api<{ classes: { id: number; name: string }[]; activeSessionId: number | null }>("/api/meta")
      .then((res) => {
        setMeta(res);
        if (res.classes[0]) {
          setClassId(String(res.classes[0].id));
          setSubjectClass(String(res.classes[0].id));
        }
        if (res.activeSessionId) setSessionId(String(res.activeSessionId));
      })
      .catch(() => undefined);
    api<{ user: { permissions: string[] } | null }>("/api/auth/me")
      .then((me) => setPermissions(me.user?.permissions ?? []))
      .catch(() => undefined);
  }, []);

  const applyGrid = useCallback((data: GridData) => {
    setGrid(data);
    const map: Record<string, number | null> = {};
    for (const day of data.days) {
      for (const period of data.periods.filter((p) => !p.isBreak)) {
        const entry = data.entries.find((e) => e.day === day && e.periodId === period.id);
        map[`${day}|${period.id}`] = entry?.subjectId ?? null;
      }
    }
    setCells(map);
    setDirty(false);
  }, []);

  const loadTimetable = useCallback(
    async (targetClass = classId, targetSession = sessionId) => {
      if (!targetClass) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({ classId: targetClass });
        if (targetSession) params.set("sessionId", targetSession);
        const res = await api<GridData>(`/api/timetables?${params}`);
        applyGrid(res);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Unable to load the timetable");
      } finally {
        setLoading(false);
      }
    },
    [applyGrid, classId, sessionId, toast],
  );

  useEffect(() => {
    if (tab !== "timetable" || !classId) return;
    const id = setTimeout(() => {
      void loadTimetable(classId, sessionId);
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, classId, sessionId]);

  const loadSetup = useCallback(async () => {
    try {
      const res = await api<{ setting: null | { workingDays: string[]; periodsPerDay: number; periodStartTime: string; periodMinutes: number; breaks: BreakRow[] }; periods: Period[] }>(
        "/api/timetable-settings",
      );
      if (res.setting) {
        setSetting({
          workingDays: res.setting.workingDays,
          periodsPerDay: String(res.setting.periodsPerDay),
          periodStartTime: res.setting.periodStartTime,
          periodMinutes: String(res.setting.periodMinutes),
        });
        setBreaks(
          (res.setting.breaks ?? []).map((b) => ({
            afterPeriod: String(b.afterPeriod),
            label: b.label,
            minutes: String(b.minutes),
            type: b.type,
          })),
        );
      }
      setPeriodPreview(res.periods ?? []);
      setSetupLoaded(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load timetable settings");
    }
  }, [toast]);

  useEffect(() => {
    if (tab !== "setup" || setupLoaded) return;
    const id = setTimeout(() => {
      void loadSetup();
    }, 0);
    return () => clearTimeout(id);
  }, [tab, setupLoaded, loadSetup]);

  const loadSubjects = useCallback(
    async (targetClass = subjectClass) => {
      if (!targetClass) return;
      try {
        const res = await api<{ subjects: Subject[] }>(`/api/subjects?classId=${targetClass}`);
        setSubjects(res.subjects ?? []);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Unable to load subjects");
      }
    },
    [subjectClass, toast],
  );

  useEffect(() => {
    if (tab !== "subjects" || !subjectClass) return;
    const id = setTimeout(() => {
      void loadSubjects(subjectClass);
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, subjectClass]);

  async function generate() {
    if (!classId) return;
    setBusy(true);
    try {
      const res = await api<{ stats: { placedPeriods: number; requiredPeriods: number; unfilledSlots: number } }>(
        "/api/timetables",
        { json: { classId: Number(classId), sessionId: sessionId ? Number(sessionId) : null } },
      );
      toast.success(
        `Timetable generated: ${res.stats.placedPeriods}/${res.stats.requiredPeriods} required periods placed (${res.stats.unfilledSlots} free periods).`,
      );
      await loadTimetable(classId, sessionId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to generate the timetable");
    } finally {
      setBusy(false);
    }
  }

  async function saveCells() {
    if (!grid?.timetable) return;
    setBusy(true);
    try {
      const entries = grid.days.flatMap((day) =>
        grid.periods
          .filter((p) => !p.isBreak)
          .map((p) => ({ day, periodId: p.id, subjectId: cells[`${day}|${p.id}`] ?? null })),
      );
      await api(`/api/timetables/${grid.timetable.id}`, { method: "PATCH", json: { entries } });
      toast.success("Timetable changes saved.");
      await loadTimetable(classId, sessionId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to save the timetable");
    } finally {
      setBusy(false);
    }
  }

  async function removeTimetable() {
    if (!grid?.timetable) return;
    setBusy(true);
    try {
      await api(`/api/timetables/${grid.timetable.id}`, { method: "DELETE" });
      toast.success("Timetable deleted.");
      setDeleteTimetable(false);
      await loadTimetable(classId, sessionId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the timetable");
    } finally {
      setBusy(false);
    }
  }

  async function saveSetup() {
    setBusy(true);
    try {
      await api("/api/timetable-settings", {
        method: "PUT",
        json: {
          sessionId: meta?.activeSessionId ?? null,
          workingDays: setting.workingDays,
          periodsPerDay: Number(setting.periodsPerDay),
          periodStartTime: setting.periodStartTime,
          periodMinutes: Number(setting.periodMinutes),
          breaks: breaks
            .filter((b) => b.label.trim())
            .map((b) => ({
              afterPeriod: Number(b.afterPeriod),
              label: b.label.trim(),
              minutes: Number(b.minutes),
              type: b.type,
            })),
        },
      });
      toast.success("Timetable configuration saved. Regenerate timetables to apply the new grid.");
      setSetupLoaded(false);
      await loadSetup();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to save the configuration");
    } finally {
      setBusy(false);
    }
  }

  async function addSubject(event: React.FormEvent) {
    event.preventDefault();
    if (!subjectClass) return;
    setBusy(true);
    try {
      await api("/api/subjects", {
        json: {
          classId: Number(subjectClass),
          name: newSubject.name.trim(),
          weeklyPeriods: Number(newSubject.weeklyPeriods),
          maxPerDay: Number(newSubject.maxPerDay),
          isActive: true,
        },
      });
      toast.success(`Subject "${newSubject.name}" added.`);
      setNewSubject({ name: "", weeklyPeriods: "4", maxPerDay: "1" });
      await loadSubjects(subjectClass);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to add the subject");
    } finally {
      setBusy(false);
    }
  }

  async function updateSubject(id: number) {
    const edit = editing[id];
    if (!edit) return;
    setBusy(true);
    try {
      await api(`/api/subjects/${id}`, {
        method: "PATCH",
        json: { weeklyPeriods: Number(edit.weeklyPeriods), maxPerDay: Number(edit.maxPerDay) },
      });
      toast.success("Subject updated.");
      setEditing(({ [id]: _removed, ...rest }) => rest);
      await loadSubjects(subjectClass);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update the subject");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSubjectActive(subject: Subject) {
    try {
      await api(`/api/subjects/${subject.id}`, { method: "PATCH", json: { isActive: !subject.isActive } });
      await loadSubjects(subjectClass);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update the subject");
    }
  }

  async function deleteSubject(id: number) {
    try {
      await api(`/api/subjects/${id}`, { method: "DELETE" });
      toast.success("Subject deleted.");
      await loadSubjects(subjectClass);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete the subject");
    }
  }

  const teachingPeriods = useMemo(() => (grid?.periods ?? []).filter((p) => !p.isBreak), [grid]);
  const assignedCount = useMemo(
    () => Object.values(cells).filter((value) => value != null).length,
    [cells],
  );

  if (!can("timetable.view")) {
    return <EmptyState title="Access denied" message="Your account does not have permission to view timetables." />;
  }

  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { key: "timetable", label: "Timetable", icon: <CalendarDays className="h-4 w-4" /> },
          ...(can("timetable.configure") ? [{ key: "subjects", label: "Subjects", icon: <Plus className="h-4 w-4" /> }] : []),
          ...(can("timetable.configure") ? [{ key: "setup", label: "Setup", icon: <Sparkles className="h-4 w-4" /> }] : []),
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "timetable" && (
        <>
          <div className="card-shadow rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Class">
                <Select value={classId} onChange={(e) => setClassId(e.target.value)} className="min-w-40">
                  <option value="">Select class</option>
                  {(meta?.classes ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="ml-auto flex flex-wrap gap-2">
                {can("timetable.generate") && (
                  <Button onClick={generate} loading={busy}>
                    <Sparkles className="h-4 w-4" />
                    Generate Timetable
                  </Button>
                )}
                {grid?.timetable && (
                  <>
                    <a
                      href={`/api/timetables/${grid.timetable.id}/pdf`}
                      className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-mist"
                    >
                      <Download className="h-4 w-4" /> Export PDF
                    </a>
                    <a
                      href={`/api/timetables/${grid.timetable.id}/pdf?inline=1`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-mist"
                    >
                      <Printer className="h-4 w-4" /> Print
                    </a>
                  </>
                )}
                {can("timetable.delete") && grid?.timetable && (
                  <Button variant="danger" onClick={() => setDeleteTimetable(true)}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                )}
              </div>
            </div>
          </div>

          {loading ? (
            <Spinner label="Loading timetable..." />
          ) : !grid || !grid.periods.length ? (
            <div className="card-shadow rounded-2xl border border-line bg-white">
              <EmptyState
                title="Timetable grid not configured"
                message="The Super Admin must configure working days, periods and breaks before a timetable can be generated."
              />
            </div>
          ) : (
            <div className="space-y-5">
              {grid.timetable && (
                <div className="card-shadow rounded-2xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-navy">{grid.timetable.name}</h3>
                      <p className="text-xs text-slate-500">
                        Status: {grid.timetable.status} • Generated {new Date(grid.timetable.generatedAt).toLocaleString("en-GB")} •{" "}
                        {assignedCount}/{grid.days.length * teachingPeriods.length} slots assigned
                      </p>
                    </div>
                    {can("timetable.edit") && (
                      <Button onClick={saveCells} disabled={!dirty} loading={busy}>
                        <Save className="h-4 w-4" />
                        {dirty ? "Save changes" : "No unsaved changes"}
                      </Button>
                    )}
                  </div>
                  {(grid.timetable.warnings ?? []).length > 0 && (
                    <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      {grid.timetable.warnings.map((warning, index) => (
                        <li key={index} className="flex gap-2">
                          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{warning}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="card-shadow overflow-hidden rounded-2xl border border-line bg-white">
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead className="bg-navy">
                      <tr>
                        <th className={thClass}>Period</th>
                        {grid.days.map((day) => (
                          <th key={day} className={`${thClass} text-center`}>
                            {day}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {grid.periods.map((period) => (
                        <tr key={period.id} className={period.isBreak ? "bg-gold-soft" : "hover:bg-mist/50"}>
                          <td className={tdClass}>
                            <p className="font-semibold text-navy">{period.label}</p>
                            <p className="text-[11px] text-slate-500">
                              {period.startTime} – {period.endTime}
                            </p>
                          </td>
                          {grid.days.map((day) => {
                            if (period.isBreak) {
                              return (
                                <td key={day} className="px-3 py-2 text-center text-xs font-bold tracking-wide text-[#7a5c00] uppercase">
                                  {period.label}
                                </td>
                              );
                            }
                            const key = `${day}|${period.id}`;
                            const value = cells[key];
                            return (
                              <td key={day} className="px-2 py-1.5">
                                {can("timetable.edit") && grid.timetable ? (
                                  <select
                                    value={value == null ? "" : String(value)}
                                    onChange={(e) => {
                                      const next = e.target.value === "" ? null : Number(e.target.value);
                                      setCells((prev) => ({ ...prev, [key]: next }));
                                      setDirty(true);
                                    }}
                                    className={`w-full rounded-lg border px-2 py-1.5 text-xs ${
                                      value == null ? "border-dashed border-line bg-white text-slate-400" : "border-line bg-white text-ink"
                                    }`}
                                  >
                                    <option value="">Free period</option>
                                    {grid.subjects
                                      .filter((s) => s.isActive)
                                      .map((subject) => (
                                        <option key={subject.id} value={subject.id}>
                                          {subject.name}
                                        </option>
                                      ))}
                                  </select>
                                ) : (
                                  <span className={`block rounded-lg px-2 py-1.5 text-center text-xs ${value == null ? "text-slate-400" : "bg-navy/5 font-medium text-navy"}`}>
                                    {value == null
                                      ? "Free"
                                      : (grid.subjects.find((s) => s.id === value)?.name ?? "Assigned")}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {grid.summary.length > 0 && (
                <TableShell>
                  <table className="min-w-full">
                    <thead className="bg-navy">
                      <tr>
                        <th className={thClass}>Subject</th>
                        <th className={thClass}>Weekly Requirement</th>
                        <th className={thClass}>Scheduled</th>
                        <th className={thClass}>Max / Day</th>
                        <th className={thClass}>Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {grid.summary.map((item) => (
                        <tr key={item.id}>
                          <td className={`${tdClass} font-medium text-navy`}>{item.name}</td>
                          <td className={tdClass}>{item.required}</td>
                          <td className={tdClass}>{item.scheduled}</td>
                          <td className={tdClass}>{item.maxPerDay}</td>
                          <td className={tdClass}>
                            {item.scheduled === item.required ? (
                              <span className="text-xs font-semibold text-emerald-700">Balanced</span>
                            ) : item.scheduled < item.required ? (
                              <span className="text-xs font-semibold text-amber-700">
                                {item.required - item.scheduled} period(s) short
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-red-700">
                                {item.scheduled - item.required} period(s) over
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableShell>
              )}

              {!grid.timetable && (
                <EmptyState
                  title="No timetable generated for this class"
                  message={
                    can("timetable.generate")
                      ? "Select the class and click Generate Timetable to run the constraint-based scheduler."
                      : "Ask the Super Admin or Principal to generate the timetable for this class."
                  }
                />
              )}
            </div>
          )}
        </>
      )}

      {tab === "subjects" && can("timetable.configure") && (
        <div className="space-y-5">
          <div className="card-shadow rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Class">
                <Select value={subjectClass} onChange={(e) => setSubjectClass(e.target.value)} className="min-w-40">
                  {(meta?.classes ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <form onSubmit={addSubject} className="flex flex-wrap items-end gap-3">
                <Field label="Subject name">
                  <Input
                    value={newSubject.name}
                    onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                    placeholder="e.g. Mathematics"
                    required
                  />
                </Field>
                <Field label="Weekly periods">
                  <Input
                    type="number"
                    min={1}
                    max={40}
                    value={newSubject.weeklyPeriods}
                    onChange={(e) => setNewSubject({ ...newSubject, weeklyPeriods: e.target.value })}
                    className="w-28"
                  />
                </Field>
                <Field label="Max / day">
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    value={newSubject.maxPerDay}
                    onChange={(e) => setNewSubject({ ...newSubject, maxPerDay: e.target.value })}
                    className="w-24"
                  />
                </Field>
                <Button type="submit" loading={busy}>
                  <Plus className="h-4 w-4" /> Add subject
                </Button>
              </form>
            </div>
          </div>

          <TableShell>
            <table className="min-w-full">
              <thead className="bg-navy">
                <tr>
                  <th className={thClass}>Subject</th>
                  <th className={thClass}>Weekly Periods</th>
                  <th className={thClass}>Max / Day</th>
                  <th className={thClass}>Status</th>
                  <th className={`${thClass} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {subjects.map((subject) => {
                  const edit = editing[subject.id];
                  return (
                    <tr key={subject.id}>
                      <td className={`${tdClass} font-medium text-navy`}>{subject.name}</td>
                      <td className={tdClass}>
                        {edit ? (
                          <Input
                            type="number"
                            min={1}
                            value={edit.weeklyPeriods}
                            onChange={(e) =>
                              setEditing((prev) => ({
                                ...prev,
                                [subject.id]: { ...edit, weeklyPeriods: e.target.value },
                              }))
                            }
                            className="w-24"
                          />
                        ) : (
                          subject.weeklyPeriods
                        )}
                      </td>
                      <td className={tdClass}>
                        {edit ? (
                          <Input
                            type="number"
                            min={1}
                            value={edit.maxPerDay}
                            onChange={(e) =>
                              setEditing((prev) => ({ ...prev, [subject.id]: { ...edit, maxPerDay: e.target.value } }))
                            }
                            className="w-24"
                          />
                        ) : (
                          subject.maxPerDay
                        )}
                      </td>
                      <td className={tdClass}>
                        <button
                          type="button"
                          onClick={() => toggleSubjectActive(subject)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            subject.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-line bg-mist text-slate-500"
                          }`}
                        >
                          {subject.isActive ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <div className="flex justify-end gap-1.5">
                          {edit ? (
                            <>
                              <Button size="sm" onClick={() => updateSubject(subject.id)} loading={busy}>
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setEditing((prev) => {
                                    const next = { ...prev };
                                    delete next[subject.id];
                                    return next;
                                  })
                                }
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setEditing((prev) => ({
                                  ...prev,
                                  [subject.id]: {
                                    weeklyPeriods: String(subject.weeklyPeriods),
                                    maxPerDay: String(subject.maxPerDay),
                                  },
                                }))
                              }
                            >
                              Edit
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteSubject(subject.id)}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                            title="Delete subject"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {subjects.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      No subjects configured for this class yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </TableShell>
        </div>
      )}

      {tab === "setup" && can("timetable.configure") && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="card-shadow rounded-2xl border border-line bg-white p-5 lg:col-span-2">
            <h3 className="text-base font-semibold text-navy">Timetable Configuration</h3>
            <p className="mt-1 text-xs text-slate-500">
              Configure academic days, daily periods, timings and breaks. Changing the grid rebuilds period rows and clears
              existing timetable entries — regenerate afterwards.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">Working Days</p>
                <div className="flex flex-wrap gap-2">
                  {ALL_DAYS.map((day) => {
                    const active = setting.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setSetting((prev) => ({
                            ...prev,
                            workingDays: active
                              ? prev.workingDays.filter((d) => d !== day)
                              : ALL_DAYS.filter((d) => prev.workingDays.includes(d) || d === day),
                          }))
                        }
                        className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition ${
                          active ? "border-navy bg-navy text-white" : "border-line bg-white text-slate-600 hover:bg-mist"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Periods per day" required>
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={setting.periodsPerDay}
                    onChange={(e) => setSetting({ ...setting, periodsPerDay: e.target.value })}
                  />
                </Field>
                <Field label="First period start" required>
                  <Input
                    type="time"
                    value={setting.periodStartTime}
                    onChange={(e) => setSetting({ ...setting, periodStartTime: e.target.value })}
                  />
                </Field>
                <Field label="Period length (minutes)" required>
                  <Input
                    type="number"
                    min={20}
                    max={120}
                    value={setting.periodMinutes}
                    onChange={(e) => setSetting({ ...setting, periodMinutes: e.target.value })}
                  />
                </Field>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">Breaks</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setBreaks((prev) => [...prev, { afterPeriod: "3", label: "Break", minutes: "20", type: "break" }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add break
                  </Button>
                </div>
                <div className="space-y-2">
                  {breaks.map((brk, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_1fr_1fr_auto]">
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        placeholder="After period"
                        value={brk.afterPeriod}
                        onChange={(e) =>
                          setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, afterPeriod: e.target.value } : b)))
                        }
                      />
                      <Input
                        placeholder="Label"
                        value={brk.label}
                        onChange={(e) =>
                          setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, label: e.target.value } : b)))
                        }
                      />
                      <Input
                        type="number"
                        min={5}
                        max={120}
                        placeholder="Minutes"
                        value={brk.minutes}
                        onChange={(e) =>
                          setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, minutes: e.target.value } : b)))
                        }
                      />
                      <Select
                        value={brk.type}
                        onChange={(e) =>
                          setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, type: e.target.value } : b)))
                        }
                      >
                        <option value="break">Short Break</option>
                        <option value="lunch">Lunch Break</option>
                        <option value="prayer">Prayer Break</option>
                      </Select>
                      <button
                        type="button"
                        onClick={() => setBreaks((prev) => prev.filter((_, i) => i !== index))}
                        className="grid place-items-center rounded-xl border border-line px-2 text-red-500 transition hover:bg-red-50"
                        title="Remove break"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {breaks.length === 0 && <p className="text-xs text-slate-500">No breaks configured.</p>}
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={saveSetup} loading={busy}>
                  <Save className="h-4 w-4" /> Save configuration
                </Button>
              </div>
            </div>
          </div>

          <div className="card-shadow rounded-2xl border border-line bg-white p-5">
            <h3 className="text-base font-semibold text-navy">Current Period Grid</h3>
            <p className="mt-1 text-xs text-slate-500">Break rows are never assigned a subject.</p>
            <ul className="mt-4 space-y-2">
              {periodPreview.map((period) => (
                <li
                  key={period.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${
                    period.isBreak ? "border-gold/40 bg-gold-soft text-[#7a5c00]" : "border-line bg-white text-ink"
                  }`}
                >
                  <span className="font-medium">{period.label}</span>
                  <span className="text-xs">
                    {period.startTime} – {period.endTime}
                  </span>
                </li>
              ))}
              {periodPreview.length === 0 && <li className="text-sm text-slate-500">No periods configured yet.</li>}
            </ul>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTimetable}
        title="Delete timetable"
        message="Delete this generated timetable? Previously archived versions remain available in reports."
        confirmLabel="Delete timetable"
        loading={busy}
        onConfirm={removeTimetable}
        onCancel={() => setDeleteTimetable(false)}
      />
    </div>
  );
}
