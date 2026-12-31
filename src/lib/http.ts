import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data as unknown as Record<string, unknown>, { status });
}

/** Wraps a route handler so every thrown error becomes a clean JSON response. */
export async function handle(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const result = await fn();
    if (result instanceof NextResponse) return result;
    if (result instanceof Response) return result as unknown as NextResponse;
    return NextResponse.json((result ?? { ok: true }) as Record<string, unknown>);
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: err.issues.map((i) => `${i.path.join(".") || "field"}: ${i.message}`) },
        { status: 422 },
      );
    }
    const pgErr = err as { code?: string; constraint?: string; detail?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        { error: `Duplicate value rejected${pgErr.constraint ? ` (${pgErr.constraint})` : ""}` },
        { status: 409 },
      );
    }
    if (pgErr?.code === "23503") {
      return NextResponse.json({ error: "Related record not found or still in use" }, { status: 409 });
    }
    console.error("[api-error]", err);
    const message = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function readJson<T>(req: Request, schema: { parse: (value: unknown) => T }): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
  return schema.parse(body);
}

export function searchParamsOf(req: Request): URLSearchParams {
  return new URL(req.url).searchParams;
}

export function paging(params: URLSearchParams, defaultSize = 10) {
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.get("pageSize") ?? defaultSize) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function clientIp(req: Request): string {
  const headers = req.headers;
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "local"
  );
}

export async function logActivity(input: {
  user?: { id: number; fullName: string; roleCode: string } | null;
  action: string;
  entity?: string;
  entityId?: string | number;
  description?: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: input.user?.id ?? null,
      userName: input.user?.fullName ?? "System",
      role: input.user?.roleCode ?? "system",
      action: input.action,
      entity: input.entity ?? null,
      entityId: input.entityId != null ? String(input.entityId) : null,
      description: input.description ?? null,
    });
  } catch (err) {
    console.error("[activity-log]", err);
  }
}

const SEQUENCE_TABLES = {
  student: "student_sequences",
  challan: "challan_sequences",
  admission: "admission_sequences",
} as const;

/**
 * Transaction-safe, never-repeating number generator.
 * Numbers are allocated with an atomic UPSERT and never released on delete.
 */
export async function nextNumber(kind: keyof typeof SEQUENCE_TABLES, prefix: string, pad = 3): Promise<string> {
  const table = SEQUENCE_TABLES[kind];
  return db.transaction(async (tx) => {
    const result = await tx.execute(
      sql.raw(
        `INSERT INTO ${table} (key, last_value) VALUES ('main', 1)
         ON CONFLICT (key) DO UPDATE SET last_value = ${table}.last_value + 1
         RETURNING last_value`,
      ),
    );
    const rows = result.rows as unknown as { last_value: number | string }[];
    const value = Number(rows[0]?.last_value ?? 1);
    return `${prefix}${String(value).padStart(pad, "0")}`;
  });
}
