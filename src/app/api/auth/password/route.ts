import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { passwordResetTokens, sessions, users } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { hashPassword } from "@/lib/auth";
import { ApiError, handle, logActivity, readJson } from "@/lib/http";
import { forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Forgot password - creates a single-use, 30 minute reset token. */
export async function POST(req: Request) {
  return handle(async () => {
    await ensureSeeded();
    const body = await readJson(req, forgotPasswordSchema);
    const email = body.email.toLowerCase();
    const found = await db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);

    const generic = {
      ok: true,
      message: "If this email is registered, a password reset link has been generated for 30 minutes.",
    };

    const user = found[0];
    if (!user) return generic;

    const token = randomBytes(24).toString("hex");
    await db.insert(passwordResetTokens).values({
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
    await logActivity({
      user: { id: user.id, fullName: user.fullName, roleCode: "system" },
      action: "PASSWORD_RESET_REQUESTED",
      entity: "users",
      entityId: user.id,
      description: `Password reset requested for ${email}.`,
    });

    // The sandbox has no SMTP transport configured, so the token is returned to
    // the caller and printed in the server log. Configure SMTP_* to email it instead.
    console.info(`[password-reset] ${email}: /login?token=${token}`);
    return {
      ...generic,
      devResetPath: `/login?token=${token}`,
      mailConfigured: Boolean(process.env.SMTP_HOST),
    };
  });
}

/** Reset password using a valid token. */
export async function PUT(req: Request) {
  return handle(async () => {
    const body = await readJson(req, resetPasswordSchema);
    const rows = await db
      .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.token, body.token),
          gt(passwordResetTokens.expiresAt, new Date()),
          isNull(passwordResetTokens.usedAt),
        ),
      )
      .limit(1);
    const record = rows[0];
    if (!record) throw new ApiError(400, "This reset link is invalid or has expired.");

    await db
      .update(users)
      .set({ passwordHash: hashPassword(body.password), updatedAt: new Date() })
      .where(eq(users.id, record.userId));
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, record.id));
    await db.delete(sessions).where(eq(sessions.userId, record.userId));
    await logActivity({
      action: "PASSWORD_RESET_COMPLETED",
      entity: "users",
      entityId: record.userId,
      description: "Password reset completed and all sessions invalidated.",
    });
    return { ok: true, message: "Password updated. You can now sign in with your new password." };
  });
}
