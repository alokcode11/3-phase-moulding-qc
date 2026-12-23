import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { AuthContext } from "./AuthContext";

import {
  loginUser,
  logoutUser,
} from "../services/authService";

import { restoreSession } from "../session";

function AuthProvider({ children }) {

  // ========================================
  // AUTHENTICATION STATE
  // ========================================

  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(true);

  const [sessionError, setSessionError] =
    useState("");

  const [processing, setProcessing] =
    useState(false);

  // Prevent outdated responses
  const requestVersion = useRef(0);

  // Prevent duplicate authentication actions
  const actionPending = useRef(false);

  // ========================================
  // SESSION VERIFICATION
  // ========================================

  const checkSession = useCallback(() => {

    if (actionPending.current) {
      return;
    }

    const version = ++requestVersion.current;

    const isCurrent = () =>
      version === requestVersion.current;

    return restoreSession()

      .then((profile) => {

        // Ignore outdated responses
        if (!isCurrent()) {
          return;
        }

        // Validate employee profile
        if (
          profile !== null &&
          (
            !profile?.id ||
            !profile?.name ||
            !profile?.role
          )
        ) {
          throw new Error(
            "Invalid employee profile"
          );
        }

        setUser(profile);

        setSessionError("");

      })

      .catch(() => {

        if (!isCurrent()) {
          return;
        }

        setUser(null);

        setSessionError(
          "Unable to verify your session."
        );

      })

      .finally(() => {

        if (isCurrent()) {
          setLoading(false);
        }

      });

  }, []);

  // ========================================
  // APPLICATION STARTUP
  // ========================================

  useEffect(() => {

    const controller = requestVersion;

    const handleFocus = () => {
      void checkSession();
    };

    // Verify session on initial application load
    void checkSession();

    // Verify session when tab regains focus
    window.addEventListener(
      "focus",
      handleFocus
    );

    return () => {

      // Invalidate outstanding requests
      controller.current++;

      window.removeEventListener(
        "focus",
        handleFocus
      );

    };

  }, [checkSession]);

  // ========================================
  // RETRY SESSION VERIFICATION
  // ========================================

  const retrySession = useCallback(() => {

    if (actionPending.current) {
      return;
    }

    setLoading(true);

    void checkSession();

  }, [checkSession]);

  // ========================================
  // EMPLOYEE LOGIN
  // ========================================

  const login = async (credentials) => {

    if (actionPending.current) {
      return;
    }

    actionPending.current = true;

    requestVersion.current++;

    setProcessing(true);

    try {

      const authenticatedUser =
        await loginUser(credentials);

      setUser(authenticatedUser);

      setSessionError("");

      return authenticatedUser;

    } finally {

      actionPending.current = false;

      setProcessing(false);

    }

  };

  // ========================================
  // EMPLOYEE LOGOUT
  // ========================================

  const logout = async () => {

    if (actionPending.current) {
      return;
    }

    actionPending.current = true;

    requestVersion.current++;

    setProcessing(true);

    try {

      await logoutUser();

      setUser(null);

      setSessionError("");

    } finally {

      actionPending.current = false;

      setProcessing(false);

    }

  };

  // ========================================
  // GLOBAL AUTHENTICATION CONTEXT
  // ========================================

  const value = {
    user,
    loading,
    processing,
    sessionError,
    isAuthenticated: Boolean(user),
    login,
    logout,
    checkSession,
    retrySession,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;