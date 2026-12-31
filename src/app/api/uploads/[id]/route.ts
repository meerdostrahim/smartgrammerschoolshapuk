import { eq } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { ApiError, handle } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Serves a stored upload (student photographs, documents, custom school logo). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const numericId = Number(id);
    if (!Number.isFinite(numericId)) throw new ApiError(400, "Invalid file reference");
    const rows = await db.select().from(uploads).where(eq(uploads.id, numericId)).limit(1);
    const file = rows[0];
    if (!file) throw new ApiError(404, "File not found");
    const bytes = Buffer.from(file.data, "base64");
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.sizeBytes),
        "Content-Disposition": `inline; filename="${file.fileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  });
}
