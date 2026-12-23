import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import { useAuth } from "../hooks/useAuth";

import {
  ROLES,
  getDashboardPath,
} from "../constants/roles";

import Login from "../pages/auth/Login";

import Dashboard from "../pages/Dashboard";

import ProtectedRoute from "./ProtectedRoute";

import Loader from "../components/common/Loader";

import Button from "../components/common/Button";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/forgot-password" element={<Login recovery="forgot" />} />
      <Route path="/reset-password" element={<Login recovery="reset" />} />
      <Route path="*" element={<SessionRoutes />} />
    </Routes>
  );
}

function SessionRoutes() {
  const { pathname } = useLocation();
  // ========================================
  // AUTHENTICATION STATE
  // ========================================

  const {
    user,
    loading,
    sessionError,
    isAuthenticated,
    retrySession,
  } = useAuth();

  // ========================================
  // INITIAL SESSION VERIFICATION
  // ========================================

  if (loading) {
    return (
      <Loader message="Verifying your session..." />
    );
  }

  // ========================================
  // SESSION VERIFICATION ERROR
  // ========================================

  if (sessionError && (pathname === "/login" || pathname === "/")) {
    return <Login />;
  }

  if (sessionError) {
    return (
      <main className="session-error-page">
        <h2>Connection Unavailable</h2>

        <p role="alert">
          {sessionError}
        </p>

        <Button
          type="button"
          onClick={retrySession}
        >
          Retry
        </Button>
      </main>
    );
  }

  // ========================================
  // DETERMINE EMPLOYEE DASHBOARD
  // ========================================

  const homePath = isAuthenticated
    ? getDashboardPath(user.role)
    : "/login";

  return (
    <Routes>
      {/* ====================================
          DEFAULT APPLICATION ROUTE
      ==================================== */}

      <Route
        path="/"
        element={
          <Navigate
            to={homePath}
            replace
          />
        }
      />

      {/* ====================================
          COMMON LOGIN PAGE
      ==================================== */}

      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate
              to={homePath}
              replace
            />
          ) : (
            <Login />
          )
        }
      />

      {/* ====================================
          SUPER ADMIN PROTECTED ROUTES
      ==================================== */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.SUPER_ADMIN,
            ]}
          />
        }
      >
        <Route
          path="/super-admin"
          element={<Dashboard />}
        />
      </Route>

      {/* ====================================
          MANAGEMENT PROTECTED ROUTES
      ==================================== */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.MANAGEMENT,
            ]}
          />
        }
      >
        <Route
          path="/management"
          element={<Dashboard />}
        />
      </Route>

      {/* ====================================
          OPERATIONS PROTECTED ROUTES
      ==================================== */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.OPERATIONS,
            ]}
          />
        }
      >
        <Route
          path="/operations"
          element={<Dashboard />}
        />
      </Route>

      {/* ====================================
          ACCESS DENIED PAGE
      ==================================== */}

      <Route
        path="/access-denied"
        element={
          <main className="session-error-page">
            <h2>Access Denied</h2>

            <p role="alert">
              Your account does not have a valid
              role assigned.
            </p>

            <p>
              Please contact your system
              administrator.
            </p>
          </main>
        }
      />

      {/* ====================================
          UNKNOWN ROUTE HANDLING
      ==================================== */}

      <Route
        path="*"
        element={
          <Navigate
            to={homePath}
            replace
          />
        }
      />
    </Routes>
  );
}

export default AppRoutes;
