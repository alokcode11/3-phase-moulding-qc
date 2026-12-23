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

import { cancelSessionCheck, restoreSession } from "../session";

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

  const checkSession = useCallback(async (options) => {
    if (actionPending.current) return;
    const version = ++requestVersion.current;

    try {
      const profile = await restoreSession(options);
      if (version !== requestVersion.current) return;
      if (profile !== null && (!profile?.id || !profile?.name || !profile?.role)) {
        throw new Error("Invalid employee profile");
      }
      setUser(profile);
      setSessionError("");
    } catch {
      if (version !== requestVersion.current) return;
      setUser(null);
      setSessionError("Unable to verify your session.");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const versions = requestVersion;
    const verify = () => { void checkSession(); };
    verify();
    window.addEventListener("focus", verify);

    return () => {
      versions.current++;
      window.removeEventListener("focus", verify);
    };
  }, [checkSession]);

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
    cancelSessionCheck();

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
    cancelSessionCheck();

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
