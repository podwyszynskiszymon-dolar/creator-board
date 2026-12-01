import { z } from "zod";

/**
 * Form rules for signing in. Used twice: in the browser (instant feedback) and
 * on the server (the real check, because anyone can skip the browser).
 *
 * Low-code comparison: this is like the "validation rules" on a Bubble or
 * FlutterFlow form, except it is code, so the server can run the same rules.
 *
 * ---------------------------------------------------------------------------
 * HAND-WRITTEN TASK FOR SZYMON (week 1)
 * ---------------------------------------------------------------------------
 * The schema below accepts any text. Make it strict so that
 * tests/unit/auth-schema.test.ts passes (run: npm test):
 *
 *   email:    trimmed, turned into lowercase, must be a valid email,
 *             at most 254 characters
 *   password: at least 12 characters, at most 200
 *             (do NOT trim passwords: spaces can be part of a password)
 *
 * Helpful zod pieces: z.string(), .trim(), .toLowerCase(), z.email(),
 * .min(n, "message"), .max(n, "message"). Docs: https://zod.dev/api
 * Write user-friendly messages, e.g. "Password must be at least 12 characters."
 * ---------------------------------------------------------------------------
 */
export const loginSchema = z.object({
  email: z.string(),
  password: z.string(),
});

export type LoginInput = z.infer<typeof loginSchema>;

// The forms below reuse the email and password rules from loginSchema, so your
// task above automatically makes these forms strict too.

export const forgotPasswordSchema = z.object({
  email: loginSchema.shape.email,
});

export const newPasswordSchema = z
  .object({
    password: loginSchema.shape.password,
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: "Passwords do not match.",
    path: ["confirm"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(200),
    password: loginSchema.shape.password,
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: "Passwords do not match.",
    path: ["confirm"],
  });

/** A 6-digit code from an authenticator app. */
export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app.");

/**
 * Settings -> Your data -> Delete account. The password is checked again on the
 * server, the 6-digit code too when two-factor login is on (checked separately,
 * because only the server knows whether it is on).
 */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your password.").max(200),
  // An unticked checkbox is simply missing from the form data.
  confirm: z.literal("on", { error: "Tick the box to confirm." }),
});
