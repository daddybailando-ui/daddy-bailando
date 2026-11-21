import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(254);
/** Supabase hashes this. 72 characters is the upper bound the hasher accepts. */
const password = z.string().min(8).max(72);

const honeypot = z.string().max(200).optional().default("");

export const signUpSchema = z
  .object({
    email,
    password,
    confirmPassword: z.string().max(72),
    next: z.string().max(500).optional().default("/"),
    website: honeypot,
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "mismatch",
  })
  .refine((value) => value.password.toLowerCase() !== value.email, {
    path: ["password"],
    message: "email",
  });

export const signInSchema = z.object({
  email,
  password: z.string().min(1).max(72),
  next: z.string().max(500).optional().default("/"),
  website: honeypot,
});

export const verifyCodeSchema = z.object({
  email,
  code: z.string().regex(/^\d{6}$/),
  next: z.string().max(500).optional().default("/"),
  website: honeypot,
});

export const emailOnlySchema = z.object({
  email,
  next: z.string().max(500).optional().default("/"),
  website: honeypot,
});

export const forgotPasswordSchema = emailOnlySchema.extend({
  next: z.string().max(500).optional().default("/reset-password"),
});

export const newPasswordSchema = z
  .object({
    password,
    confirmPassword: z.string().max(72),
    website: honeypot,
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "mismatch",
  });

export type AuthFailure = "invalid" | "mismatch" | "email" | "credentials" | "unverified" | "code" | "limited" | "cooldown" | "unavailable" | "forbidden";

/** Field names only. The password itself is never returned. */
export function authFieldErrors(error: z.ZodError): AuthFailure {
  const issue = error.issues[0];
  if (issue?.message === "mismatch") return "mismatch";
  if (issue?.message === "email") return "email";
  return "invalid";
}
