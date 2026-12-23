import { useState } from "react";
import { ArrowLeft, ArrowRight, Copy, LockKeyhole } from "lucide-react";
import { Link, Navigate, useLocation, useMatch } from "react-router-dom";

import Button from "../../components/common/Button";
import Input from "../../components/forms/Input";
import { useAuth } from "../../hooks/useAuth";
import { requestPasswordReset, resetPassword } from "../../services/authService";
import { CompanyEmail, FormError } from "./AuthFields";

function RecoveryMessage({ title, children }) {
  return (
    <div role="status">
      <h1>{title}</h1>
      <p className="login-subtitle">{children}</p>
    </div>
  );
}

function AdminHelp({ email }) {
  const [feedback, setFeedback] = useState("");
  const message = `Please help me reset my PQC password for ${email}. I can provide my employee ID for verification.`;

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(message);
      setFeedback("Copied. Send this request to your system administrator.");
    } catch {
      setFeedback("Select and copy the request above.");
    }
  }

  return (
    <>
      <RecoveryMessage title="Contact your administrator">
        Email recovery is unavailable. Send this request to your plant’s
        system administrator through your usual support channel.
      </RecoveryMessage>
      <p className="login-request">{message}</p>
      <Button icon={Copy} fullWidth onClick={copyRequest}>Copy request</Button>
      {feedback && <p className="login-subtitle" role="status">{feedback}</p>}
    </>
  );
}

function PasswordRecovery() {
  const { pathname, hash, state } = useLocation();
  const [token, setToken] = useState(null);
  const isReset = Boolean(useMatch("/reset-password"));

  // Start a fresh form even when a second link opens in this same tab.
  // Keep the secret in memory only and remove the fragment from history.
  if (isReset && hash) {
    const tokens = new URLSearchParams(hash.slice(1)).getAll("token");
    const incoming = tokens.length === 1 && /^[a-f0-9]{64}$/.test(tokens[0])
      ? tokens[0] : null;
    if (incoming !== token) setToken(incoming);
    return <Navigate to={pathname} replace />;
  }

  return <RecoveryForm isReset={isReset} token={token} initialEmail={state?.email} />;
}

function RecoveryForm({ isReset, token, initialEmail }) {
  const { checkSession } = useAuth();
  const [email, setEmail] = useState("");
  const [result, setResult] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    const password = fields.get("password");
    if (isReset && password !== fields.get("confirmation")) {
      setError("The passwords do not match. Please enter them again.");
      return;
    }

    setError("");
    setPending(true);
    try {
      if (isReset) {
        await resetPassword(token, password);
        void checkSession({ renew: false });
        setResult("changed");
      } else {
        const address = fields.get("email").trim();
        setEmail(address);
        setResult(await requestPasswordReset(address));
      }
    } catch (err) {
      setError(err.name === "TimeoutError" || err.name === "TypeError"
        ? "Unable to connect. Check your connection and try again."
        : err.message);
    } finally {
      setPending(false);
    }
  }

  let content;
  if (result === "support") {
    content = <AdminHelp email={email} />;
  } else if (result === "success") {
    content = (
      <RecoveryMessage title="Check your email">
        If your email matches an active account, you’ll receive a reset link.
        It expires in 15 minutes. Check your spam folder or contact your
        administrator if it doesn’t arrive.
      </RecoveryMessage>
    );
  } else if (result === "changed") {
    content = (
      <RecoveryMessage title="Password updated">
        Use your new password the next time you sign in.
      </RecoveryMessage>
    );
  } else if (isReset && !token) {
    content = (
      <RecoveryMessage title="Invalid reset link">
        Open the complete link from your email or request a new one.
      </RecoveryMessage>
    );
  } else {
    content = (
      <>
        <h1>{isReset ? "Set a new password" : "Forgot password?"}</h1>
        <p className="login-subtitle">
          {isReset
            ? "Use 12 to 128 characters for your new password."
            : "Enter your company email to get a reset link."}
        </p>
        <form className="login-form" onSubmit={handleSubmit}>
          <FormError message={error} />
          {isReset ? (
            <>
              <Input
                label="New password"
                name="password"
                type="password"
                placeholder="Enter a new password"
                icon={LockKeyhole}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
              <Input
                label="Confirm password"
                name="confirmation"
                type="password"
                placeholder="Re-enter your password"
                icon={LockKeyhole}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </>
          ) : <CompanyEmail defaultValue={initialEmail ?? ""} />}
          <Button type="submit" fullWidth loading={pending} icon={ArrowRight}>
            {pending ? "Please wait…" : isReset ? "Update password" : "Send reset link"}
          </Button>
        </form>
      </>
    );
  }

  return (
    <>
      {content}
      {isReset && result !== "changed" && (
        <Link className="login-return" to="/forgot-password">Request a new link</Link>
      )}
      <Link className="login-return" to="/login" replace>
        <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
      </Link>
    </>
  );
}

export default PasswordRecovery;
