import { z } from "zod";

// Accept credentials and an optional device preference.
export const loginSchema = z.strictObject({
    // Normalize company email.
    email: z.string().trim().toLowerCase()
        .regex(/^[^\s@]+@pgel\.in$/),

    // Preserve password spaces and case.
    password: z.string().min(6).max(128),

    // Trust a device only on explicit opt-in.
    rememberMe: z.boolean().default(false),
});