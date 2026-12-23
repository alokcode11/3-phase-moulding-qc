import { z } from "zod";
import { consumeReset, issueReset } from "./password-reset.service.js";

const requestSchema = z.strictObject({
    email: z.string().trim().toLowerCase().max(254)
        .pipe(z.email()).refine(value => value.endsWith("@pgel.in")),
});

const resetSchema = z.strictObject({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    password: z.string().min(12).max(128),
});

// Short per-IP burst limit in addition to the per-account MongoDB cooldown.
export function limitRecovery(req, res, next) {
    res.set("Cache-Control", "no-store");

    if (req.get("X-QC-Request") !== "1" || !req.is("application/json")) {
        return res.status(403).json({ success: false });
    }

    const now = Date.now();
    const state = req.app.locals;
    if (!state.recoveryWindow || state.recoveryWindow.until <= now) {
        state.recoveryWindow = { until: now + 60_000, counts: new Map() };
    }

    const { counts, until } = state.recoveryWindow;
    const key = req.path + ":" + req.ip;
    const count = counts.get(key) ?? 0;
    if (count >= 12 || (count === 0 && counts.size >= 10000)) {
        res.set("Retry-After", String(Math.ceil((until - now) / 1000)));
        return res.status(429).json({ success: false });
    }

    counts.set(key, count + 1);
    return next();
}

export function forgotPassword(req, res) {
    const input = requestSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false });

    const mailer = req.app.locals.recoveryMailer;
    if (!mailer) return res.status(503).json({ success: false });

    // Keep account lookups and SMTP timing out of the public response.
    issueReset(input.data.email, mailer).catch(() => {
        console.error("PQC password recovery request failed");
    });
    return res.status(202).json({ success: true });
}

export async function resetPassword(req, res) {
    const input = resetSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false });

    try {
        const { token, password } = input.data;
        const success = await consumeReset(token, password, req.app.locals.recoveryMailer);
        return res.status(success ? 200 : 400).json({ success });
    } catch {
        return res.status(500).json({ success: false });
    }
}
