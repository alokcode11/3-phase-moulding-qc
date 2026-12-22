import { useState } from "react";

import { LogOut } from "lucide-react";

import { useAuth } from "../hooks/useAuth";

import Button from "../components/common/Button";

function Dashboard() {
  const {
    user,
    logout,
    processing,
  } = useAuth();

  const [error, setError] = useState("");

  const handleLogout = async () => {
    setError("");

    try {
      await logout();
    } catch {
      setError(
        "Unable to sign out. Please try again."
      );
    }
  };

  return (
    <main className="dashboard-placeholder">
      <section className="dashboard-card">
        <span className="dashboard-label">
          MOULDING QC
        </span>

        <h1>
          Welcome, {user.name}
        </h1>

        <p>
          You have successfully signed in.
        </p>

        <div className="dashboard-role">
          <span>Assigned Role</span>

          <strong>
            {user.role.replaceAll("_", " ")}
          </strong>
        </div>

        {error && (
          <p
            className="dashboard-error"
            role="alert"
          >
            {error}
          </p>
        )}

        <Button
          variant="secondary"
          icon={LogOut}
          loading={processing}
          onClick={handleLogout}
        >
          Sign Out
        </Button>
      </section>
    </main>
  );
}

export default Dashboard;