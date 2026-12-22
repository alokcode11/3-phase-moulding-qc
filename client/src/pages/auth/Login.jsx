import { useState } from "react";

import {
  Mail,
  LockKeyhole,
  LogIn,
  Layers3,
  ShieldCheck,
  AlertCircle,
  Factory,
} from "lucide-react";

import Input from "../../components/forms/Input";

import Button from "../../components/common/Button";

import { useAuth } from "../../hooks/useAuth";

import "./Login.css";

function Login() {
  const { login, processing } = useAuth();

  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (processing) {
      return;
    }

    setError("");

    const form = event.currentTarget;

    const formData = new FormData(form);

    const credentials = {
      email: String(
        formData.get("email") || ""
      ).trim(),

      password: String(
        formData.get("password") || ""
      ),

      rememberMe:
        formData.get("rememberMe") === "on",
    };

    try {
      await login(credentials);
    } catch (error) {
      if (
        error.name === "TimeoutError" ||
        error.name === "TypeError"
      ) {
        setError(
          "Unable to connect to the server. Please try again."
        );
      } else {
        setError(
          error.message ||
            "Something went wrong. Please try again."
        );
      }
    } finally {
      const passwordInput =
        form.elements.namedItem("password");

      if (passwordInput) {
        passwordInput.value = "";
      }
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand-section">
        <div className="login-brand">
          <div className="login-brand-icon">
            <Layers3 size={27} />
          </div>

          <div>
            <strong>Moulding QC</strong>

            <span>Quality Management System</span>
          </div>
        </div>

        <div className="login-brand-content">
          <div className="login-industry-label">
            <Factory size={18} />

            <span>Manufacturing Quality Control</span>
          </div>

          <h1>
            3-Phase
            <br />

            Moulding
            <br />

            <span>Quality Check</span>
          </h1>

          <p>
            Manage inspections, monitor production
            quality and maintain quality records
            across manufacturing plants.
          </p>

          <div className="login-stages">
            <div>
              <span>01</span>
              First Part Inspection
            </div>

            <div>
              <span>02</span>
              Two-Hourly Time Check
            </div>

            <div>
              <span>03</span>
              Last Part Inspection
            </div>
          </div>
        </div>

        <div className="login-brand-footer">
          Internal Manufacturing Application
        </div>
      </section>

      <section className="login-form-section">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <Layers3 size={26} />
            Moulding QC
          </div>

          <div className="login-heading">
            <div className="login-access-icon">
              <ShieldCheck size={27} />
            </div>

            <h2>Welcome back</h2>

            <p>
              Sign in with your employee account
              to continue.
            </p>
          </div>

          <form
            className="login-form"
            onSubmit={handleSubmit}
          >
            {error && (
              <div
                className="login-error"
                role="alert"
              >
                <AlertCircle size={18} />

                <span>{error}</span>
              </div>
            )}

            <Input
              label="Company Email"
              type="email"
              name="email"
              placeholder="name@pgel.in"
              icon={Mail}
              autoComplete="username"
              pattern=".+@[pP][gG][eE][lL][.][iI][nN]"
              title="Enter your @pgel.in company email"
              required
            />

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

            <div className="login-preference">
              <label>
                <input
                  type="checkbox"
                  name="rememberMe"
                />

                <span>Remember me</span>
              </label>

              <p>
                Use only on your personal or
                trusted device.
              </p>
            </div>

            <Button
              type="submit"
              fullWidth
              loading={processing}
              icon={LogIn}
            >
              {processing
                ? "Signing in..."
                : "Sign In"}
            </Button>
          </form>

          <div className="login-support">
            Unable to access your account?
            <br />

            Contact your system administrator.
          </div>
        </div>
      </section>
    </main>
  );
}

export default Login;