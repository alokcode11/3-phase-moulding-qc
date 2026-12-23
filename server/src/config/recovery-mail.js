import nodemailer from "nodemailer";

export function createRecoveryMailer(env) {
    const { SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM } = env;
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !MAIL_FROM) return null;

    const port = Number(env.SMTP_PORT || 587);
    const origin = new URL(env.CLIENT_ORIGIN);
    const local = env.NODE_ENV === "development" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);

    if (!Number.isInteger(port) || port < 1 || port > 65535 ||
        !(origin.protocol === "https:" || (local && origin.protocol === "http:"))) {
        throw new Error("Invalid password recovery configuration");
    }

    const transport = nodemailer.createTransport({
        host: SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
    });

    function send(to, subject, text) {
        return transport.sendMail({ from: MAIL_FROM, to, subject, text });
    }

    return {
        sendLink(email, token) {
            // Fragments aren't sent to the web server or written to HTTP access logs.
            const link = new URL("/reset-password", origin);
            link.hash = new URLSearchParams({ token }).toString();
            return send(email, "Reset your PQC password", [
                "Use this link to set a new PQC password within 15 minutes.",
                link.href,
                "If you didn't request this change, ignore this email. Never share this link.",
            ].join("\n\n"));
        },

        sendConfirmation(email) {
            return send(email, "Your PQC password has changed",
                "Your PQC password was reset and previous sessions have ended. " +
                "If you did not make this change, contact your system administrator immediately.");
        },
    };
}
