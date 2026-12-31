import { db } from "@/db";
import { uploads } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, handle, readJson } from "@/lib/http";
import { uploadSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

/** Validated file upload (base64 payload). Only PNG/JPEG/WEBP/PDF up to 2MB are accepted. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await readJson(req, uploadSchema);
    const base64 = body.dataBase64.includes(",") ? body.dataBase64.split(",")[1]! : body.dataBase64;
    const buffer = Buffer.from(base64, "base64");
    if (!buffer.length) throw new ApiError(400, "The uploaded file is empty.");
    if (buffer.length > MAX_BYTES) throw new ApiError(413, "File too large. The maximum allowed size is 2 MB.");

    const safeName = body.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
    const [row] = await db
      .insert(uploads)
      .values({
        fileName: safeName,
        mimeType: body.mimeType,
        sizeBytes: buffer.length,
        data: buffer.toString("base64"),
        uploadedBy: user.id,
      })
      .returning({ id: uploads.id, fileName: uploads.fileName, mimeType: uploads.mimeType, sizeBytes: uploads.sizeBytes });

    return {
      upload: { ...row, url: `/api/uploads/${row!.id}` },
    };
  });
}
