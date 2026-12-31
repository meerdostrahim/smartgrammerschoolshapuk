export type GenPeriod = {
  id: number;
  sequence: number;
  label: string;
  isBreak: boolean;
  periodNumber: number | null;
};

export type GenSubject = {
  id: number;
  name: string;
  weeklyPeriods: number;
  maxPerDay: number;
};

export type GenEntry = {
  day: string;
  periodId: number;
  subjectId: number | null;
  label: string | null;
};

export type GenResult = {
  entries: GenEntry[];
  warnings: string[];
  requiredPeriods: number;
  availableSlots: number;
  placedPeriods: number;
  unfilledSlots: number;
};

/**
 * Constraint-based class timetable generator.
 * - never places a subject inside a break row
 * - respects weekly requirements and per-day maximums
 * - avoids repeating a subject twice in the same day whenever possible
 * - reports (never silently drops) requirements that cannot be satisfied
 */
export function generateTimetable(
  days: string[],
  periods: GenPeriod[],
  subjects: GenSubject[],
  seed = 1,
): GenResult {
  const ordered = [...periods].sort((a, b) => a.sequence - b.sequence);
  const teaching = ordered.filter((p) => !p.isBreak);
  const warnings: string[] = [];

  const active = subjects.filter((s) => s.weeklyPeriods > 0);
  const remaining = new Map<number, number>();
  const perDay = new Map<string, number>();
  let requiredPeriods = 0;
  for (const s of active) {
    remaining.set(s.id, s.weeklyPeriods);
    requiredPeriods += s.weeklyPeriods;
    for (const d of days) perDay.set(`${s.id}|${d}`, 0);
  }

  const availableSlots = days.length * teaching.length;
  if (active.length === 0) {
    warnings.push("No active subjects with weekly periods were found for this class.");
  }
  if (requiredPeriods > availableSlots) {
    warnings.push(
      `Weekly requirement (${requiredPeriods} periods) exceeds available teaching slots (${availableSlots}). ` +
        `${requiredPeriods - availableSlots} period(s) could not be placed — increase periods per day, add working days, or reduce weekly requirements.`,
    );
  }

  const random = (() => {
    let state = (seed * 2654435761) % 2147483647 || 1;
    return () => {
      state = (state * 48271) % 2147483647;
      return (state % 1000) / 1000;
    };
  })();

  const order = [...active];
  const entries: GenEntry[] = [];
  let placed = 0;
  const repeatWarned = new Set<number>();
  const maxDayWarned = new Set<number>();

  for (const day of days) {
    for (const period of teaching) {
      const candidates = order
        .filter((s) => (remaining.get(s.id) ?? 0) > 0)
        .map((s) => ({
          subject: s,
          left: remaining.get(s.id) ?? 0,
          usedToday: perDay.get(`${s.id}|${day}`) ?? 0,
          jitter: random(),
        }));

      let pick: (typeof candidates)[number] | undefined;

      // 1. ideal: not yet used today and under the daily maximum
      const ideal = candidates.filter((c) => c.usedToday === 0 && c.usedToday < Math.max(1, c.subject.maxPerDay));
      if (ideal.length) {
        pick = ideal.sort((a, b) => b.left - a.left || b.jitter - a.jitter)[0];
      }
      // 2. repeat allowed within daily maximum
      if (!pick) {
        const withinMax = candidates.filter((c) => c.usedToday < Math.max(1, c.subject.maxPerDay));
        if (withinMax.length) {
          pick = withinMax.sort((a, b) => a.usedToday - b.usedToday || b.left - a.left)[0];
          if (!repeatWarned.has(pick.subject.id)) {
            repeatWarned.add(pick.subject.id);
            warnings.push(`${pick.subject.name} had to be repeated on the same day to satisfy its weekly requirement.`);
          }
        }
      }
      // 3. relax daily maximum (still better than leaving a required period unplaced)
      if (!pick) {
        const anyLeft = candidates.filter((c) => c.usedToday === 0) ?? [];
        if (anyLeft.length) {
          pick = anyLeft.sort((a, b) => b.left - a.left)[0];
        }
      }
      if (!pick && candidates.length) {
        pick = candidates.sort((a, b) => a.usedToday - b.usedToday || b.left - a.left)[0];
        if (pick && !maxDayWarned.has(pick.subject.id)) {
          maxDayWarned.add(pick.subject.id);
          warnings.push(
            `${pick.subject.name} exceeds its maximum periods per day because no other subject requirement remained.`,
          );
        }
      }

      if (pick) {
        remaining.set(pick.subject.id, (remaining.get(pick.subject.id) ?? 0) - 1);
        perDay.set(`${pick.subject.id}|${day}`, (perDay.get(`${pick.subject.id}|${day}`) ?? 0) + 1);
        placed += 1;
        entries.push({ day, periodId: period.id, subjectId: pick.subject.id, label: pick.subject.name });
      } else {
        entries.push({ day, periodId: period.id, subjectId: null, label: null });
      }
    }
  }

  for (const s of active) {
    const left = remaining.get(s.id) ?? 0;
    if (left > 0) {
      warnings.push(`${s.name}: ${left} required period(s) could not be scheduled (no slots left).`);
    }
  }

  const unfilledSlots = availableSlots - placed;
  if (unfilledSlots > 0) {
    warnings.push(`${unfilledSlots} period(s) remain unfilled (free periods) in the weekly grid.`);
  }

  return { entries, warnings, requiredPeriods, availableSlots, placedPeriods: placed, unfilledSlots };
}

export type PeriodBuildConfig = {
  periodsPerDay: number;
  periodStartTime: string;
  periodMinutes: number;
  breaks: { afterPeriod: number; label: string; minutes: number; type: string }[];
};

export type PeriodRow = {
  sequence: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  breakType: string | null;
  periodNumber: number | null;
};

/** Expands a compact timetable configuration into ordered period / break rows. */
export function buildPeriodRows(cfg: PeriodBuildConfig): PeriodRow[] {
  const rows: PeriodRow[] = [];
  const [h, m] = cfg.periodStartTime.split(":").map((v) => Number(v) || 0);
  let cursor = h * 60 + m;
  const fmt = (mins: number) => {
    const wrapped = ((mins % 1440) + 1440) % 1440;
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  };
  let sequence = 0;
  for (let p = 1; p <= cfg.periodsPerDay; p += 1) {
    sequence += 1;
    rows.push({
      sequence,
      label: `Period ${p}`,
      startTime: fmt(cursor),
      endTime: fmt(cursor + cfg.periodMinutes),
      isBreak: false,
      breakType: null,
      periodNumber: p,
    });
    cursor += cfg.periodMinutes;
    const brk = cfg.breaks.find((b) => Number(b.afterPeriod) === p);
    if (brk) {
      sequence += 1;
      rows.push({
        sequence,
        label: brk.label || "Break",
        startTime: fmt(cursor),
        endTime: fmt(cursor + Number(brk.minutes)),
        isBreak: true,
        breakType: brk.type || "break",
        periodNumber: null,
      });
      cursor += Number(brk.minutes);
    }
  }
  return rows;
}

export function subjectLoadSummary(
  entries: { subjectId: number | null; day: string }[],
  subjects: GenSubject[],
): { id: number; name: string; required: number; scheduled: number; maxPerDay: number }[] {
  return subjects.map((s) => ({
    id: s.id,
    name: s.name,
    required: s.weeklyPeriods,
    scheduled: entries.filter((e) => e.subjectId === s.id).length,
    maxPerDay: s.maxPerDay,
  }));
}
