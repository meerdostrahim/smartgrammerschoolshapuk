# Smart Grammar School Sub Campus Shapuk — School Management System (SGST)

A complete, production-quality school management portal for **Smart Grammar School Sub Campus Shapuk**:
student management, admissions, fee management, fee challans, examination results, an automatic
(constraint-based) timetable generator, reporting, user management and role-based access control.

Branding palette: Navy `#011658`, Secondary Navy `#061F62`, Golden Yellow `#F4BF10`, White `#FFFFFF`,
Light Background `#F5F7FB`, Text `#17213A`, Success `#50CD0B`, Accent Orange `#C46412`, Border `#E5E9F2`.

---

## 1. Technology stack (as deployed in this sandbox)

| Layer | Implementation |
| --- | --- |
| Frontend | React 19 + TypeScript + Tailwind CSS v4 + Lucide icons + React Hook Form style forms + Zod validation + Recharts + Next.js App Router |
| Backend | Node.js REST API (Next.js Route Handlers, `src/app/api/**`), TypeScript, Zod request validation |
| Database | PostgreSQL + Drizzle ORM (typed schema in `src/db/schema.ts`, "Prisma-style" model layer) |
| Auth | Session cookie (`sgst_session`, HTTP-only, SameSite=Lax), bcrypt password hashing, DB-backed sessions, login rate limiting |
| PDF | `pdf-lib` server-side PDF generation (challans, result cards, admission forms, timetables, reports) |
| File uploads | Validated base64 uploads stored in the `uploads` table (PNG/JPEG/WEBP/PDF, max 2 MB) |

> **Stack note:** the brief asked for React + Express + MySQL + Prisma. This sandbox runtime provides
> Next.js (App Router) + PostgreSQL + Drizzle. All requested *behaviour* is implemented with the same
> architecture: a REST API layer (`/api/...`), typed models, migrations via `drizzle-kit push`, server-side
> permission checks, and React Router–style navigation (Next App Router). The schema keeps the requested
> table names (`users`, `roles`, `permissions`, `user_permissions`, `students`, `student_sequences`,
> `admissions`, `admission_documents`, `fees`, `challans`, `challan_sequences`, `results`, `result_subjects`,
> `academic_sessions`, `classes`, `sections`, `subjects`, `timetable_settings`, `periods`, `class_timetables`,
> `activity_logs`, plus `timetable_entries`, `grading_rules`, `settings`, `sessions`, `login_attempts`,
> `password_reset_tokens`, `uploads`, `admission_sequences`). **There is no teachers table or teacher module.**

---

## 2. Only three roles

| Role | Summary |
| --- | --- |
| **Super Admin** | Full control: all modules, users, privileges, settings, deletions |
| **Principal** | Administrative viewing + editing. **Can never delete** any record and cannot manage users/settings — enforced on the server |
| **Recripter** | Daily office operations: register students, admissions, fee entries, challans, result entry, print permitted documents. Cannot edit students, cannot delete anything, cannot configure/generate timetables |

Privileges are stored per user in `user_permissions` and are always intersected with the **role ceiling**
(`src/lib/permissions.ts`). A Super Admin can only hand out privileges that the target role is allowed to
hold, so privilege escalation is impossible. Every API route re-checks the privilege server-side —
hiding buttons is never the only protection.

### Seeded accounts

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@sgst.edu.pk` | `Admin@1234` |
| Principal | `principal@sgst.edu.pk` | `Principal@1234` |
| Recripter | `recripter@sgst.edu.pk` | `Recripter@1234` |
| Recripter (office) | `office@sgst.edu.pk` | `Recripter@1234` |

---

## 3. Setup

```bash
# 1. Environment
cp .env.example .env         # DATABASE_URL is already provided in the sandbox
# 2. Install
npm install
# 3. Create/patch tables (Drizzle migrations)
npx drizzle-kit push
# 4. Run
npm run dev                  # development
npm run build && npm start   # production
```

The database is **seeded automatically and idempotently** on the first request to
`/api/health`, `/api/auth/login` or `/api/auth/me` (`ensureSeeded()` in `src/db/seed.ts`). The seed creates
roles, permissions, four users, two academic sessions, 13 classes with A/B sections, class-wise subjects with
weekly period requirements, grading bands, timetable settings + periods, 36 students (`SGSPK-001…036`),
admission applications (`SGADM-001…`), fee records, challans (`SGSS-001…`), examination results and a generated
timetable for every class.

### Cloudflare Workers

The project uses OpenNext to deploy Next.js to Cloudflare Workers. In Cloudflare Workers Builds, set the build
command to `npm run cf:build` and the deploy command to `npm run cf:deploy`. Set `DATABASE_URL` and any other
secrets as Worker secrets in Cloudflare; do not commit them in `.dev.vars`.

For local Worker preview, run `npm run cf:preview`.

To re-seed from scratch:

```bash
psql "$DATABASE_URL" -c "TRUNCATE students, fees, challans, results, result_subjects, admissions, admission_documents, class_timetables, timetable_entries, activity_logs, users, roles, permissions, user_permissions, sessions, login_attempts, settings, student_sequences, challan_sequences, admission_sequences RESTART IDENTITY CASCADE;"
```

---

## 4. Environment variables

```env
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
# Optional
COOKIE_SECURE=true          # set when the app is served over HTTPS
SMTP_HOST=                  # when set, password reset links are treated as emailed
```

Secrets are only read server-side; nothing sensitive is exposed to the browser bundle.

---

## 5. Official school branding

`public/branding/school-logo.png` holds the school crest and is the single source of branding used by the
login page, sidebar, dashboard, PDF challans, result cards, admission forms, timetable printouts and reports.
A Super Admin can replace the crest without touching code: **Settings → School Profile → School Logo**
(uploaded crest is stored in the `uploads` table and referenced by `settings.school.logoUrl`, which is honoured
by both the UI and every PDF generator).

---

## 6. Application modules

* **Dashboard** — role-specific. Super Admin: 8 KPI cards, monthly fee collection, paid vs unpaid, students by
  class, exam performance, monthly admissions, recent students/admissions/fees/challans/results/activity and
  quick actions. Principal: same analytical view without user statistics and without any delete actions.
  Recripter: simple office dashboard (today's admissions, today's fee entries, pending payments, challans,
  recent result entries, quick actions).
* **Students** — registry with search (name / roll / father / contact), class, section and status filters,
  pagination. Automatic roll number `SGSPK-001`, `SGSPK-002`, … generated inside a transaction with an atomic
  UPSERT on `student_sequences`; numbers are **never** reused after deletion (soft delete). Student profile shows
  fee history, challans and results.
* **Admissions** — full admission form (student, guardian and document sections with validated uploads),
  reference `SGADM-001…`, status workflow (Pending / Approved / Rejected), printable/downloadable application
  PDF, and one-click conversion of an approved admission into a student record with a fresh roll number.
* **Fees & Challans** — fee entries with tuition / admission / examination / other charges, month or term,
  due date, partial payments and automatic `Paid / Unpaid / Partial / Overdue` status. Challan generator
  produces a unique reference `SGSS-001…` (transactional sequence, unique constraint, numbers never released
  even when cancelled) and a printable **bank copy + student copy** PDF in school colours with the crest.
* **Results** — subject-wise marks entry with automatic totals, percentage, grade and pass/fail status using
  configurable grading bands. Branded result card page with print + PDF export.
* **Timetable** — Super Admin configures working days, periods per day, first period time, period length and
  breaks (short / lunch / prayer). Subjects are configured per class with weekly periods and max periods per day.
  The generator (`src/lib/timetable.ts`) is constraint-based: it never fills break rows, honours weekly
  requirements and daily maximums, avoids repeating a subject in one day whenever possible, and reports every
  requirement it cannot satisfy instead of dropping it. Grids can be edited manually (breaks rejected) and
  saved, printed or exported as PDF. Only a Super Admin can delete a timetable.
* **User Management** (Super Admin) — create Principal / Recripter accounts, reset passwords, activate or
  deactivate, delete, and assign individual privileges with checkboxes grouped by module.
* **Reports** — student registration, class-wise students, admissions, monthly fee collection, pending fees,
  challan register, examination results, class performance and timetable register, with date/class/session
  filters plus in-browser print and PDF export.
* **Settings** (Super Admin) — school profile and logo, fee categories, grading bands, classes, sections and
  academic sessions.

---

## 7. REST API reference

All endpoints return JSON except the PDF routes. Authentication is a session cookie; every route validates the
session and the required privilege. Errors: `{ "error": "message", "details"?: [...] }`.

### Auth
| Method | Route | Privilege | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | public (rate limited) | Sign in, sets session cookie |
| POST | `/api/auth/logout` | session | Terminates the session |
| GET | `/api/auth/me` | session | Current user + permissions + branding |
| POST | `/api/auth/password` | public | Forgot password → single-use 30-minute reset token |
| PUT | `/api/auth/password` | token | Set a new password, invalidates all sessions |

### Users & privileges
| Method | Route | Privilege | Purpose |
| --- | --- | --- | --- |
| GET | `/api/users` | `users.manage` | List accounts + permission catalogue + role ceilings |
| POST | `/api/users` | `users.manage` | Create account (privileges capped to role ceiling) |
| GET/PATCH/DELETE | `/api/users/{id}` | `users.manage` | Read / update (details, password, role, status, privileges) / soft delete |

### Students
| Method | Route | Privilege | Purpose |
| --- | --- | --- | --- |
| GET | `/api/students` | `students.view` | Paginated registry (`q`, `classId`, `sectionId`, `status`, `page`, `pageSize`, `all=1`) |
| POST | `/api/students` | `students.add` | Register student + allocate next roll number |
| GET | `/api/students/{id}` | `students.view` | Profile with fees, challans, results, admission |
| PATCH | `/api/students/{id}` | `students.edit` | Update student (roll number immutable) |
| DELETE | `/api/students/{id}` | `students.delete` | Soft delete / archive |

### Admissions
`GET|POST /api/admissions` (`admissions.view` / `admissions.add`), `GET|PATCH|DELETE /api/admissions/{id}`
(`admissions.edit` / `admissions.delete`), `GET /api/admissions/{id}/pdf?inline=1` (application PDF).

### Fees & challans
`GET|POST /api/fees` (`fees.view` / `fees.add`), `GET|PATCH|DELETE /api/fees/{id}` (`fees.edit` / `fees.delete`),
`GET|POST /api/challans` (`fees.view` / `fees.generate_challan`), `GET|DELETE /api/challans/{id}`
(`fees.delete` cancels, number stays reserved), `GET /api/challans/{id}/pdf?inline=1`.

### Results
`GET|POST /api/results` (`results.view` / `results.add`), `GET|PATCH|DELETE /api/results/{id}`
(`results.edit` / `results.delete`), `GET /api/results/{id}/pdf?inline=1`.

### Timetable
`GET|PUT /api/timetable-settings` (`timetable.view` / `timetable.configure`),
`GET|POST /api/subjects`, `PATCH|DELETE /api/subjects/{id}` (`timetable.configure`),
`GET /api/timetables?classId=&sessionId=` (`timetable.view`), `POST /api/timetables` (`timetable.generate`),
`GET|PATCH|DELETE /api/timetables/{id}` (`timetable.edit` / `timetable.delete`),
`GET /api/timetables/{id}/pdf?inline=1`.

### Dashboard, reports, settings, files
`GET /api/dashboard` (any session), `GET /api/activity?limit=` (`activity.view`),
`GET /api/reports?type=…&format=json|pdf` (`reports.view`), `GET /api/meta` (shared lookups),
`GET|PUT /api/settings` (`settings.manage` for writes), `POST /api/uploads`, `GET /api/uploads/{id}`,
`GET /api/health` (liveness + lazy seed).

---

## 8. Security checklist

* Passwords hashed with bcrypt (cost 10); hashes never leave the server.
* HTTP-only, SameSite=Lax session cookie; server-side session table with expiry; logout deletes the session row.
* Login rate limiting: 5 failed attempts per email within 10 minutes → HTTP 429.
* Zod validation on every mutating endpoint; parameterised SQL through Drizzle (no string concatenation).
* Role ceiling intersection on every read/write; the Principal and Recripter cannot delete anything even by
  calling the API directly (verified: `DELETE /api/students/1` as Principal → `403`).
* Uploads restricted to PNG/JPEG/WEBP/PDF up to 2 MB, served from `/api/uploads/{id}` with the stored MIME type.
* `activity_logs` records logins, logouts, creations, updates, deletions, privilege changes, challan and
  timetable generation.
* Roll numbers and challan/serial numbers are allocated with atomic `INSERT … ON CONFLICT DO UPDATE … RETURNING`
  inside a transaction and protected by UNIQUE constraints, so duplicates are impossible and deleted records
  never release numbers.

---

## 9. Project structure

```
src/
  app/
    (app)/                  authenticated shell pages
      dashboard/ students/ students/[id]/ admissions/ fees/ results/ results/[id]/
      timetable/ users/ reports/ settings/
    api/                    REST API route handlers (auth, users, students, admissions,
                            fees, challans, results, subjects, timetables, dashboard,
                            reports, settings, uploads, meta, activity, health)
    login/                  branded login + forgot/reset password
    layout.tsx  page.tsx  globals.css
  components/
    AppShell.tsx            sidebar, top bar, search, notifications, profile menu
    ui.tsx                  buttons, cards, modal, confirm dialog, toast, badges, table shells
  db/
    schema.ts               Drizzle/PostgreSQL schema (29 tables)
    seed.ts                 idempotent seed + ensureSeeded()
    index.ts                pooled Drizzle client
  lib/
    auth.ts                 bcrypt, sessions, effective permissions
    permissions.ts          permission catalogue, role ceilings and defaults
    http.ts                 API errors, JSON helpers, activity logging, sequence generator
    timetable.ts            period builder + constraint-based timetable generator
    pdf.ts                  branded PDFs (challan, result card, admission, timetable, report)
    settings.ts             school profile / grading helpers
    validation.ts           Zod schemas
    utils.ts                formatting, grading maths, fee status, month helpers
public/branding/school-logo.png   official school crest
```

---

## 10. Verified test matrix

| Check | Result |
| --- | --- |
| Super Admin: all modules accessible | ✅ |
| Principal: view/edit students & admissions, generate/edit timetables | ✅ |
| Principal: `DELETE /api/students/1` → `403`, `POST /api/students` → `403`, `/api/users` → `403` | ✅ |
| Recripter: `PATCH /api/students/1` → `403`, `POST /api/timetables` → `403`, `POST /api/students` → `200` | ✅ |
| Recripter: `PATCH /api/fees/{}` → `403`; Super Admin → `200` | ✅ |
| Privilege escalation blocked: Principal granted `students.delete`/`users.manage` → only `students.view` stored | ✅ |
| Roll numbers unique and monotonic (`SGSPK-001…`, next allocation `SGSPK-037` after 36 seeded students) | ✅ |
| Challan references unique (`SGSS-001…`), duplicate request → `409` | ✅ |
| Timetable generator: breaks never filled (`400` on manual attempt), weekly loads reported | ✅ |
| PDFs: challan (bank + student copy), result card, admission form, timetable, report → valid `%PDF` output with crest, school name and colours | ✅ |
| Logout terminates session (`/api/auth/me` returns `user: null`) | ✅ |
