export const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  (import.meta.env?.DEV ? "http://localhost:5000" : "")
).replace(/\/+$/, "");

export const REQUEST_TIMEOUT = 20_000;

// Coordinate authentication changes across tabs.
export function withAuthLock(action) {
  const locks = globalThis.navigator?.locks;

  return locks
    ? locks.request(
        "moulding-qc-session",
        action
      )
    : action();
}
