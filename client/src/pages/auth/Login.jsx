import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, ClipboardCheck, Clock3, ListChecks,
  LockKeyhole, ShieldCheck,
} from "lucide-react";

import logo from "../../assets/pg-logo.png";
import mould from "../../assets/mould-assembly.svg";
import Input from "../../components/forms/Input";
import Button from "../../components/common/Button";
import { useAuth } from "../../hooks/useAuth";
import { CompanyEmail, FormError } from "./AuthFields";
import PasswordRecovery from "./PasswordRecovery";
import "./Login.css";

function SignIn() {
  const { login, processing, sessionError, retrySession } = useAuth();
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (processing) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    setError("");

    try {
      await login({
        email: fields.get("email").trim(),
        password: fields.get("password"),
        rememberMe: fields.has("rememberMe"),
      });
    } catch (err) {
      setError(err.name === "TimeoutError" || err.name === "TypeError"
        ? "Unable to connect to the server. Please try again."
        : err.message || "Unable to sign in. Please try again.");
    } finally {
      const password = form.elements.namedItem("password");
      if (password) password.value = "";
    }
  }

  return (
    <>
      <h1>Welcome back</h1>
      <p className="login-subtitle">Sign in to your PQC account to continue.</p>

      <form className="login-form" onSubmit={handleSubmit}>
        <FormError message={error} />
        {sessionError && !error && (
          <div className="login-error" role="alert">
            {sessionError}
            <button type="button" onClick={retrySession}>Retry</button>
          </div>
        )}
        <CompanyEmail onChange={(event) => setEmail(event.target.value)} />
        <Input
          label="Password"
          type="password"
          name="password"
          placeholder="Enter your password"
          icon={LockKeyhole}
          autoComplete="current-password"
          minLength={6}
          maxLength={128}
          required
        />
        <div className="login-options">
          <label>
            <input type="checkbox" name="rememberMe" aria-describedby="trust-note" />
            Remember me
          </label>
          <Link to="/forgot-password" state={{ email }}>
            Forgot password?
          </Link>
        </div>

        <p className="login-trust-note" id="trust-note">
          Only remember this device if you don’t share it with others.
        </p>
        <Button type="submit" fullWidth loading={processing} icon={ArrowRight}>
          {processing ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </>
  );
}

function Login({ recovery }) {
  return (
    <main className="login-page">
      <header className="login-brand">
        <img src={logo} alt="PG" />
        <span>PQC</span>
      </header>

      <div className="login-layout">
        <section className="login-visual" aria-label="PQC inspection stages">
          <img src={mould} alt="" />
          <h2>Moulding Quality Control</h2>
          <ul>
            <li><ClipboardCheck /> First part</li>
            <li><Clock3 /> Time check</li>
            <li><ListChecks /> Last part</li>
          </ul>
        </section>

        <section className="login-card" aria-label="Employee access">
          {recovery ? <PasswordRecovery key={recovery} /> : <SignIn />}
          <div className="login-notice">
            <ShieldCheck size={17} aria-hidden="true" />
            For authorized PG employees only
          </div>
        </section>
      </div>
    </main>
  );
}

export default Login;
