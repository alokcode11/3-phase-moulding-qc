let pending;

// Share one check in this tab and queue checks across supported tabs.
export function restoreSession() {
    if (!pending) {
        const locks = globalThis.navigator?.locks;

        // Coordinate authentication checks between browser tabs.
        const task = locks
            ? locks.request(
                "moulding-qc-session",
                () => restore()
            )
            : restore();

        // Release the current request after completion.
        pending = task.finally(() => {
            pending = undefined;
        });
    }

    return pending;
}

// Verify the existing session and renew only when necessary.
async function restore() {
    const base =
        import.meta.env?.VITE_API_URL ||
        (
            import.meta.env?.DEV
                ? "http://localhost:5000"
                : ""
        );

    // Prevent stalled requests from blocking other browser tabs.
    const options = {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
    };

    // Retrieve current authentication information.
    const check = () => fetch(
        base + "/api/auth/me",
        options
    );

    let response = await check();

    // Attempt renewal after authentication failure.
    if (response.status === 401) {
        response = await fetch(
            base + "/api/auth/renew",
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