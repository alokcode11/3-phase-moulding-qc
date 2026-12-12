import { z } from "zod";

// Accept only email and password.
export const loginSchema = z.strictObject({
    // Normalize company email.
    email: z.string().trim().toLowerCase().regex(/^[^\s@]+@pgel\.in$/),

    // Preserve password spaces and case.
    password: z.string().min(6).max(128),
});