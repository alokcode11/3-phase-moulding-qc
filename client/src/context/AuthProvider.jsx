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

  // Currently authenticated employee
  const [user, setUser] = useState(null);

  // Initial session verification
  const [loading, setLoading] = useState(true);

  // Session verification errors
  const [sessionError, setSessionError] =
    useState("");

  // Login and logout request status
  const [processing, setProcessing] =
    useState(false);

  // Prevent outdated requests from updating state
  const requestVersion = useRef(0);

  // Prevent duplicate authentication actions
  const actionPending = useRef(false);

  // ========================================
  // VERIFY EXISTING SESSION
  // ========================================

  const checkSession = useCallback(async () => {

    if (actionPending.current) {
      return;
    }

    const version = ++requestVersion.current;

    try {

      // Wait for backend session verification
      const currentUser = await restoreSession();

      // Ignore outdated responses
      if (version !== requestVersion.current) {
        return;
      }

      // Validate authenticated employee details
      if (
        currentUser !== null &&
        (
          !currentUser?.id ||
          !currentUser?.name ||
          !currentUser?.role
        )
      ) {
        throw new Error("Invalid employee profile");
      }

      setUser(currentUser);

      setSessionError("");

    } catch {

      if (version === requestVersion.current) {

        setUser(null);

        setSessionError(
          "Unable to verify your session."
        );

      }

    } finally {

      if (version === requestVersion.current) {
        setLoading(false);
      }

    }

  }, []);

  // ========================================
  // RESTORE SESSION ON APPLICATION START
  // ========================================

  useEffect(() => {

    void checkSession();

    const handleFocus = () => {
      void checkSession();
    };

    window.addEventListener(
      "focus",
      handleFocus
    );

    return () => {

      requestVersion.current++;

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