# 3-Phase Moulding QC

## PQC sign-in and password recovery

Start the API with `npm run dev` in `server` and Vite with `npm run dev` in
`client`. Open `/login` on the client. For a new checkout, run `npm ci` in each
directory first.

### Reset emails

Use the approved company mail service. Set these variables in the server's
secret store or in the existing ignored `server/.env` for local development.
Keep the existing database and session settings. Never put email credentials in
the Vite client.

| Server setting | Value |
| --- | --- |
| `CLIENT_ORIGIN` | The trusted frontend origin. Use HTTPS in deployment or `http://localhost:5173` in development. |
| `SMTP_HOST` | Outgoing mail server hostname |
| `SMTP_PORT` | 587 for STARTTLS (default) or 465 for implicit TLS |
| `SMTP_USER` | SMTP account name |
| `SMTP_PASS` | SMTP credential from the mail administrator |
| `MAIL_FROM` | Approved sender email address |

Restart the API after changing its environment. Configure the frontend host to
serve the SPA on direct visits to `/forgot-password` and `/reset-password`.
Do not log request bodies on authentication endpoints.

Without SMTP configuration the form offers a request to copy to internal
support. It does not send mail or change the password. With SMTP configured,
an eligible employee receives a single-use link valid for 15 minutes.
A successful reset invalidates previous sessions and remembered devices.
New passwords must be 12–128 characters. Existing passwords still work.

Run `npm test` in `server` to check the flow with simulated email and database
operations. For a deployment check, use an approved test employee mailbox to
verify delivery, the reset link, and sign-in with the new password.
