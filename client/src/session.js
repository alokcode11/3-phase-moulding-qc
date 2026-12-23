import { API_BASE_URL, REQUEST_TIMEOUT, withAuthLock } from "./services/api.js";

let pending;

// Login/logout supersede even a shared check in browsers without Web Locks.
export function cancelSessionCheck() {
    pending?.controller.abort();
    pending = undefined;
}

// A reset needs a fresh check, never a pre-reset response or device renewal.
export function restoreSession({ renew = true } = {}) {
    if (pending && renew) return pending.task;
    if (!renew) cancelSessionCheck();

    const current = { controller: new AbortController() };
    current.task = withAuthLock(() => restore(renew, current.controller.signal)).finally(() => {
        if (pending === current) pending = undefined;
    });
    pending = current;
    return current.task;
}

async function restore(renew, cancelled) {
    // Prevent stalled requests from blocking other browser tabs.
    const options = {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.any([cancelled, AbortSignal.timeout(REQUEST_TIMEOUT)]),
    };

    // Retrieve current authentication information.
    const check = () => fetch(
        API_BASE_URL + "/api/auth/me",
        options
    );

    let response = await check();

    // Attempt renewal after authentication failure.
    if (renew && response.status === 401) {
        response = await fetch(
            API_BASE_URL + "/api/auth/renew",
            {
                ...options,

                method: "POST",

                headers: {
                    "X-QC-Request": "1",
                },
            }
        );

        // Another tab may have already restored the session.
        // Verify authentication once without creating a retry loop.
        if (response.status === 409) {
            response = await check();
        }
    }

    // Return signed-out status when authentication is unavailable.
    if (response.status === 401) {
        return null;
    }

    // Keep server errors separate from authentication failures.
    if (!response.ok) {
        throw new Error("Unable to restore session");
    }

    // Return the verified employee profile.
    return (await response.json()).user;
}
