const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? "http://localhost:5000"
    : "");

const REQUEST_TIMEOUT = 20000;

// Coordinate authentication changes across tabs.
function withAuthLock(action) {
  const locks = globalThis.navigator?.locks;

  return locks
    ? locks.request(
        "moulding-qc-session",
        action
      )
    : action();
}

// Authenticate employee.
export async function loginUser({
  email,
  password,
  rememberMe,
}) {
  const response = await withAuthLock(() =>
    fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-QC-Request": "1",
      },

      credentials: "include",

      cache: "no-store",

      signal: AbortSignal.timeout(
        REQUEST_TIMEOUT
      ),

      body: JSON.stringify({
        email: email.trim(),
        password,
        rememberMe: rememberMe === true,
      }),
    })
  );

  if (response.status === 400) {
    throw new Error(
      "Please check your email and password."
    );
  }

  if (response.status === 401) {
    throw new Error(
      "Invalid email or password."
    );
  }

  if (!response.ok) {
    throw new Error(
      "Login service is currently unavailable."
    );
  }

  const data = await response.json();

  if (
    !data.success ||
    !data.user?.id ||
    !data.user?.role ||
    !data.user?.name
  ) {
    throw new Error(
      "Unable to verify employee details."
    );
  }

  return data.user;
}

// End the authenticated session.
export async function logoutUser() {
  const response = await withAuthLock(() =>
    fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",

      credentials: "include",

      cache: "no-store",

      headers: {
        "X-QC-Request": "1",
      },

      signal: AbortSignal.timeout(
        REQUEST_TIMEOUT
      ),
    })
  );

  if (response.status !== 204) {
    throw new Error(
      "Logout failed. Please try again."
    );
  }
}

async function recoveryRequest(action, body) {
  const response = await fetch(`${API_BASE_URL}/api/auth/${action}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-QC-Request": "1",
    },
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    body: JSON.stringify(body),
  });

  if (response.status === 429) {
    throw new Error("Too many requests. Please try again in a few minutes.");
  }

  if (response.status === 400) {
    throw new Error(action === "forgot-password"
      ? "Enter a valid @pgel.in email address."
      : "This link is invalid or has expired. Request a new link.");
  }

  if (response.status === 503 && action === "forgot-password") {
    return "support";
  }

  if (!response.ok || !(await response.json()).success) {
    throw new Error("Password recovery is unavailable. Contact your system administrator.");
  }

  return "success";
}

export function requestPasswordReset(email) {
  return recoveryRequest("forgot-password", { email });
}

export function resetPassword(token, password) {
  return recoveryRequest("reset-password", { token, password });
}
