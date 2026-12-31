import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import {
  academicSessions,
  activityLogs,
  admissionSequences,
  admissions,
  challanSequences,
  challans,
  classTimetables,
  classes,
  fees,
  gradingRules,
  periods,
  permissions,
  resultSubjects,
  results,
  roles,
  sections,
  settings,
  studentSequences,
  students,
  subjects,
  timetableEntries,
  timetableSettings,
  userPermissions,
  users,
} from "@/db/schema";
import { PERMISSION_DEFS, ROLE_DEFS, ROLE_DEFAULTS, type RoleCode } from "@/lib/permissions";
import { buildPeriodRows, generateTimetable } from "@/lib/timetable";
import { DEFAULT_GRADING, SCHOOL_DEFAULT, computeResult, feeStatus, monthLabel } from "@/lib/utils";

const SEED_LOCK = 918273;

let memorySeedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!memorySeedPromise) {
    memorySeedPromise = runSeed().catch((err) => {
      memorySeedPromise = null;
      console.error("[seed] failed", err);
    });
  }
  return memorySeedPromise;
}

function rng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const FIRST_NAMES = [
  "Ahmad", "Ali", "Usman", "Bilal", "Hamza", "Zainab", "Ayesha", "Fatima", "Hira", "Maryam",
  "Ibrahim", "Hassan", "Hussain", "Saad", "Danish", "Kiran", "Noor", "Sana", "Rida", "Alina",
  "Rehan", "Tahir", "Naveed", "Shahzaib", "Imran", "Laiba", "Anaya", "Zoya", "Mehak", "Areeba",
  "Faizan", "Kamran", "Waleed", "Arsalan", "Junaid", "Sadaf",
];
const LAST_NAMES = ["Khan", "Ahmed", "Hussain", "Shah", "Ali", "Baig", "Iqbal", "Raza", "Malik", "Noor"];
const FATHERS = ["Muhammad", "Abdul", "Ghulam", "Shah", "Syed", "Mirza", "Haji"];

export async function runSeed(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [SEED_LOCK]);
    const existing = await client.query<{ key: string }>(
      "SELECT key FROM settings WHERE key = 'seeded' LIMIT 1",
    );
    if (existing.rows.length) return;

    const rand = rng(20250815);
    const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)] as T;
    const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const shiftDays = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return iso(d);
    };

    /* ---------------- roles & permissions ---------------- */
    const roleRows = await db.insert(roles).values(ROLE_DEFS).returning();
    const roleId = (code: RoleCode) => roleRows.find((r) => r.code === code)!.id;

    const permRows = await db
      .insert(permissions)
      .values(PERMISSION_DEFS.map((p, index) => ({ ...p, sortOrder: index })))
      .returning();
    const permId = (code: string) => permRows.find((p) => p.code === code)!.id;

    /* ---------------- users ---------------- */
    const pwd = (plain: string) => bcrypt.hashSync(plain, 10);
    const userRows = await db
      .insert(users)
      .values([
        {
          fullName: "Muhammad Ali Shah",
          email: "admin@sgst.edu.pk",
          passwordHash: pwd("Admin@1234"),
          roleId: roleId("super_admin"),
          status: "active",
        },
        {
          fullName: "Fatima Noor",
          email: "principal@sgst.edu.pk",
          passwordHash: pwd("Principal@1234"),
          roleId: roleId("principal"),
          status: "active",
        },
        {
          fullName: "Bilal Ahmed",
          email: "recripter@sgst.edu.pk",
          passwordHash: pwd("Recripter@1234"),
          roleId: roleId("recripter"),
          status: "active",
        },
        {
          fullName: "Ayesha Karim",
          email: "office@sgst.edu.pk",
          passwordHash: pwd("Recripter@1234"),
          roleId: roleId("recripter"),
          status: "active",
        },
      ])
      .returning();

    const userPermValues: { userId: number; permissionId: number }[] = [];
    for (const u of userRows) {
      const role = roleRows.find((r) => r.id === u.roleId)!;
      if (role.code === "super_admin") continue;
      for (const code of ROLE_DEFAULTS[role.code as RoleCode]) {
        userPermValues.push({ userId: u.id, permissionId: permId(code) });
      }
    }
    await db.insert(userPermissions).values(userPermValues);
    const admin = userRows[0]!;
    const recripter = userRows[2]!;

    /* ---------------- settings ---------------- */
    await db.insert(settings).values([
      {
        key: "school",
        value: {
          ...SCHOOL_DEFAULT,
          feeCategories: ["Transport Fee", "Uniform Fee", "Books & Stationery", "Late Fee Fine", "Annual Fund"],
        },
      },
    ]);

    /* ---------------- grading ---------------- */
    await db.insert(gradingRules).values(
      DEFAULT_GRADING.map((g, index) => ({
        grade: g.grade,
        minPercentage: g.minPercentage,
        maxPercentage: g.maxPercentage,
        remarks: g.remarks ?? null,
        sortOrder: index,
      })),
    );

    /* ---------------- sessions ---------------- */
    const now = new Date();
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const sessionRows = await db
      .insert(academicSessions)
      .values([
        {
          name: `${startYear - 1}-${startYear}`,
          startDate: `${startYear - 1}-04-01`,
          endDate: `${startYear}-03-31`,
          isActive: false,
        },
        {
          name: `${startYear}-${startYear + 1}`,
          startDate: `${startYear}-04-01`,
          endDate: `${startYear + 1}-03-31`,
          isActive: true,
        },
      ])
      .returning();
    const activeSession = sessionRows[sessionRows.length - 1]!;

    /* ---------------- classes & sections ---------------- */
    const classNames = ["Playgroup", "Nursery", "KG", ...Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`)];
    const classRows = await db
      .insert(classes)
      .values(classNames.map((name, index) => ({ name, displayOrder: index + 1, isActive: true })))
      .returning();
    const sectionRows = await db
      .insert(sections)
      .values(classRows.flatMap((c) => ["A", "B"].map((name) => ({ classId: c.id, name }))))
      .returning();

    /* ---------------- subjects ---------------- */
    const preSubjects: [string, number, number][] = [
      ["English", 5, 2],
      ["Urdu", 5, 2],
      ["Mathematics", 5, 2],
      ["Islamiat", 4, 1],
      ["General Knowledge", 4, 1],
      ["Rhymes & Art", 4, 1],
      ["Physical Education", 3, 1],
    ];
    const primarySubjects: [string, number, number][] = [
      ["English", 6, 2],
      ["Urdu", 5, 2],
      ["Mathematics", 6, 2],
      ["Islamiat", 4, 1],
      ["General Science", 4, 1],
      ["Social Studies", 3, 1],
      ["Computer Science", 2, 1],
    ];
    const middleSubjects: [string, number, number][] = [
      ["English", 6, 2],
      ["Urdu", 5, 2],
      ["Mathematics", 6, 2],
      ["Islamiat", 4, 1],
      ["General Science", 5, 1],
      ["Computer Science", 4, 1],
    ];

    const subjectValues: { classId: number; name: string; weeklyPeriods: number; maxPerDay: number }[] = [];
    classRows.forEach((c, index) => {
      const template = index < 3 ? preSubjects : index < 8 ? primarySubjects : middleSubjects;
      for (const [name, weekly, maxPerDay] of template) {
        subjectValues.push({ classId: c.id, name, weeklyPeriods: weekly, maxPerDay });
      }
    });
    const subjectRows = await db.insert(subjects).values(subjectValues).returning();

    /* ---------------- timetable settings ---------------- */
    const cfg = {
      periodsPerDay: 6,
      periodStartTime: "08:00",
      periodMinutes: 40,
      breaks: [
        { afterPeriod: 3, label: "Break", minutes: 20, type: "break" },
        { afterPeriod: 5, label: "Lunch Break", minutes: 30, type: "lunch" },
      ],
    };
    const [settingRow] = await db
      .insert(timetableSettings)
      .values({
        sessionId: activeSession.id,
        workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        periodsPerDay: cfg.periodsPerDay,
        periodStartTime: cfg.periodStartTime,
        periodMinutes: cfg.periodMinutes,
        breaks: cfg.breaks,
        updatedBy: admin.id,
      })
      .returning();
    const periodRows = await db
      .insert(periods)
      .values(buildPeriodRows(cfg).map((p) => ({ ...p, settingId: settingRow!.id })))
      .returning();

    /* ---------------- students ---------------- */
    const studentValues: (typeof students.$inferInsert)[] = [];
    const totalStudents = 36;
    for (let i = 0; i < totalStudents; i += 1) {
      const cls = classRows[(i + 3) % classRows.length]!;
      const clsSections = sectionRows.filter((s) => s.classId === cls.id);
      const section = clsSections[i % clsSections.length]!;
      const first = FIRST_NAMES[i % FIRST_NAMES.length]!;
      const last = pick(LAST_NAMES);
      studentValues.push({
        rollNo: `SGSPK-${String(i + 1).padStart(3, "0")}`,
        fullName: `${first} ${last}`,
        fatherName: `${pick(FATHERS)} ${last}`,
        cnic: `71502-${between(1000000, 9999999)}-${between(1, 9)}`,
        dateOfBirth: `${startYear - between(5, 15)}-${String(between(1, 12)).padStart(2, "0")}-${String(
          between(1, 28),
        ).padStart(2, "0")}`,
        gender: ["Zainab", "Ayesha", "Fatima", "Hira", "Maryam", "Kiran", "Noor", "Sana", "Rida", "Alina", "Laiba", "Anaya", "Zoya", "Mehak", "Areeba", "Sadaf"].includes(first)
          ? "Female"
          : "Male",
        classId: cls.id,
        sectionId: section.id,
        address: `House ${between(1, 90)}, ${pick(["Shapuk Bazaar", "Chowk Shapuk", "Nala Road", "Karimabad Colony"])}, Shapuk`,
        contactNumber: `+92 3${between(10, 49)} ${between(1000000, 9999999)}`,
        guardianContact: `+92 3${between(10, 49)} ${between(1000000, 9999999)}`,
        admissionDate: shiftDays(-between(10, 900)),
        status: i === 33 ? "Inactive" : "Active",
        createdBy: recripter.id,
      });
    }
    const studentRows = await db.insert(students).values(studentValues).returning();
    await db
      .insert(studentSequences)
      .values({ key: "main", lastValue: totalStudents })
      .onConflictDoUpdate({ target: studentSequences.key, set: { lastValue: totalStudents } });

    /* ---------------- admissions ---------------- */
    const admissionValues: (typeof admissions.$inferInsert)[] = [];
    for (let i = 0; i < 12; i += 1) {
      const cls = classRows[between(0, classRows.length - 1)]!;
      const first = FIRST_NAMES[between(0, FIRST_NAMES.length - 1)]!;
      const last = pick(LAST_NAMES);
      const linked = i > 7 ? studentRows[i] : null;
      admissionValues.push({
        reference: `SGADM-${String(i + 1).padStart(3, "0")}`,
        studentId: linked?.id ?? null,
        sessionId: activeSession.id,
        studentName: linked?.fullName ?? `${first} ${last}`,
        fatherName: linked?.fatherName ?? `${pick(FATHERS)} ${last}`,
        dateOfBirth: `${startYear - between(4, 12)}-0${between(1, 9)}-${String(between(10, 28))}`,
        gender: i % 2 === 0 ? "Male" : "Female",
        bForm: `71502-${between(1000000, 9999999)}-${between(1, 9)}`,
        previousClass: cls.displayOrder > 1 ? classNames[cls.displayOrder - 2] : "None",
        classAppliedId: cls.id,
        previousSchool: pick(["Government High School Shapuk", "Al-Falah Public School", "Iqra Model School", "None"]),
        guardianName: `${pick(FATHERS)} ${last}`,
        relationship: pick(["Father", "Uncle", "Brother", "Mother"]),
        contactNumber: `+92 3${between(10, 49)} ${between(1000000, 9999999)}`,
        alternateContact: `+92 5${between(10, 89)} ${between(1000000, 9999999)}`,
        address: `House ${between(1, 90)}, Shapuk`,
        status: i < 6 ? "Approved" : i < 9 ? "Pending" : "Rejected",
        createdAt: new Date(Date.now() - (i + 1) * 3 * 24 * 3600 * 1000),
        createdBy: recripter.id,
      });
    }
    await db.insert(admissions).values(admissionValues);
    await db
      .insert(admissionSequences)
      .values({ key: "main", lastValue: 12 })
      .onConflictDoUpdate({ target: admissionSequences.key, set: { lastValue: 12 } });

    /* ---------------- fees & challans ---------------- */
    const months = [2, 1, 0].map((back) => {
      const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      return monthLabel(d);
    });

    const feeValues: (typeof fees.$inferInsert)[] = [];
    studentRows.forEach((student, sIdx) => {
      const cls = classRows.find((c) => c.id === student.classId)!;
      const tuition = 1400 + cls.displayOrder * 120;
      months.forEach((month, mIdx) => {
        const isCurrent = mIdx === months.length - 1;
        const admissionFee = mIdx === 0 && sIdx % 6 === 0 ? 2500 : 0;
        const examinationFee = mIdx === 1 ? 600 : 0;
        const otherCharges = sIdx % 5 === 0 ? 300 : 0;
        const total = tuition + admissionFee + examinationFee + otherCharges;
        let paid = total;
        if (isCurrent) {
          const roll = rand();
          paid = roll < 0.45 ? total : roll < 0.6 ? Math.round(total * 0.5) : 0;
        } else if (sIdx % 11 === 0) {
          paid = 0;
        }
        feeValues.push({
          studentId: student.id,
          sessionId: activeSession.id,
          feeMonth: month,
          tuitionFee: tuition,
          admissionFee,
          examinationFee,
          otherCharges,
          otherChargesLabel: otherCharges ? "Transport Fee" : null,
          totalAmount: total,
          paidAmount: paid,
          dueDate: shiftDays(isCurrent ? 10 : -20 + mIdx * 30),
          paymentStatus: feeStatus(total, paid, shiftDays(isCurrent ? 10 : -20 + mIdx * 30)),
          paidDate: paid >= total ? shiftDays(isCurrent ? -3 : -35 + mIdx * 30) : null,
          createdBy: recripter.id,
        });
      });
    });
    const feeRows = await db.insert(fees).values(feeValues).returning();

    const challanValues: (typeof challans.$inferInsert)[] = [];
    const challanFeeRows = feeRows.filter((f) => f.feeMonth === months[1] || f.feeMonth === months[2]);
    challanFeeRows.forEach((fee, index) => {
      const no = `SGSS-${String(index + 1).padStart(3, "0")}`;
      challanValues.push({
        challanNo: no,
        serialNo: no,
        feeId: fee.id,
        studentId: fee.studentId,
        sessionId: activeSession.id,
        issueDate: shiftDays(-40 + (index % 20)),
        dueDate: fee.dueDate,
        totalAmount: fee.totalAmount,
        status: fee.paidAmount >= fee.totalAmount ? "Paid" : "Issued",
        createdBy: recripter.id,
      });
    });
    await db.insert(challans).values(challanValues);
    await db
      .insert(challanSequences)
      .values({ key: "main", lastValue: challanValues.length })
      .onConflictDoUpdate({ target: challanSequences.key, set: { lastValue: challanValues.length } });

    /* ---------------- results ---------------- */
    const examNames = ["First Term Examination", "Mid Term Examination"];
    for (let i = 0; i < 24; i += 1) {
      const student = studentRows[i]!;
      const cls = classRows.find((c) => c.id === student.classId)!;
      const clsSubjects = subjectRows.filter((s) => s.classId === cls.id).slice(0, 5);
      const subjectInputs = clsSubjects.map((sub) => ({
        subjectName: sub.name,
        totalMarks: 100,
        obtainedMarks: between(38, 98),
      }));
      const computed = computeResult(subjectInputs, DEFAULT_GRADING);
      const [resultRow] = await db
        .insert(results)
        .values({
          studentId: student.id,
          sessionId: activeSession.id,
          classId: student.classId,
          sectionId: student.sectionId,
          examName: examNames[i % 2]!,
          examDate: shiftDays(-between(15, 70)),
          totalMarks: computed.totalMarks,
          obtainedMarks: computed.obtainedMarks,
          percentage: computed.percentage,
          grade: computed.grade,
          status: computed.status,
          remarks: computed.status === "Pass" ? "Keep up the good work." : "Needs consistent effort.",
          createdBy: recripter.id,
        })
        .returning();
      await db.insert(resultSubjects).values(
        subjectInputs.map((sub) => ({
          resultId: resultRow!.id,
          subjectName: sub.subjectName,
          totalMarks: sub.totalMarks,
          obtainedMarks: sub.obtainedMarks,
          grade: computed.grade,
        })),
      );
    }

    /* ---------------- timetables ---------------- */
    for (const cls of classRows) {
      const clsSubjects = subjectRows.filter((s) => s.classId === cls.id && s.isActive);
      const generated = generateTimetable(
        settingRow!.workingDays,
        periodRows.map((p) => ({
          id: p.id,
          sequence: p.sequence,
          label: p.label,
          isBreak: p.isBreak,
          periodNumber: p.periodNumber,
        })),
        clsSubjects.map((s) => ({
          id: s.id,
          name: s.name,
          weeklyPeriods: s.weeklyPeriods,
          maxPerDay: s.maxPerDay,
        })),
        cls.id,
      );
      const [tt] = await db
        .insert(classTimetables)
        .values({
          classId: cls.id,
          sessionId: activeSession.id,
          settingId: settingRow!.id,
          name: `${cls.name} Timetable ${activeSession.name}`,
          warnings: generated.warnings,
          generatedBy: admin.id,
        })
        .returning();
      if (generated.entries.length) {
        await db.insert(timetableEntries).values(
          generated.entries.map((e) => ({
            timetableId: tt!.id,
            day: e.day,
            periodId: e.periodId,
            subjectId: e.subjectId,
            label: e.label,
          })),
        );
      }
    }

    /* ---------------- activity log samples ---------------- */
    await db.insert(activityLogs).values([
      {
        userId: admin.id,
        userName: admin.fullName,
        role: "super_admin",
        action: "SYSTEM_SETUP",
        entity: "settings",
        description: "Initialised school profile, classes, sections, subjects and grading rules.",
        createdAt: new Date(Date.now() - 6 * 24 * 3600 * 1000),
      },
      {
        userId: recripter.id,
        userName: recripter.fullName,
        role: "recripter",
        action: "STUDENT_CREATED",
        entity: "students",
        description: "Registered new student records for the current academic session.",
        createdAt: new Date(Date.now() - 4 * 24 * 3600 * 1000),
      },
      {
        userId: recripter.id,
        userName: recripter.fullName,
        role: "recripter",
        action: "CHALLAN_GENERATED",
        entity: "challans",
        description: `Generated ${challanValues.length} fee challans for ${months[1]}.`,
        createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      },
      {
        userId: admin.id,
        userName: admin.fullName,
        role: "super_admin",
        action: "TIMETABLE_GENERATED",
        entity: "timetables",
        description: "Generated class-wise timetables for all classes.",
        createdAt: new Date(Date.now() - 20 * 3600 * 1000),
      },
    ]);

    await db
      .insert(settings)
      .values({ key: "seeded", value: { at: new Date().toISOString() } as never })
      .onConflictDoNothing();
    await db.execute(sql`SELECT 1`);
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [SEED_LOCK]);
    } catch {
      /* ignore */
    }
    client.release();
  }
}
