// Share one restoration attempt between callers in this tab.
let pending;

// Prevent duplicate simultaneous session restoration requests.
export function restoreSession() {
    if (!pending) {
        pending = restore().finally(() => {
            pending = undefined;
        });
    }

    return pending;
}

// Check the current session and renew only when necessary.
async function restore() {
    const base =
        import.meta.env?.VITE_API_URL ||
        (
            import.meta.env?.DEV
                ? "http://localhost:5000"
                : ""
        );

    // Allow the browser to manage authentication cookies.
    const options = {
        credentials: "include",

        cache: "no-store",
    };

    // Verify the existing authenticated session.
    let response = await fetch(
        base + "/api/auth/me",
        options
    );

    // Attempt renewal only after authentication failure.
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
    }

    // No valid session or trusted credential remains.
    if (response.status === 401) {
        return null;
    }

    // Keep server failures separate from authentication failures.
    if (!response.ok) {
        throw new Error("Unable to restore session");
    }

    return (await response.json()).user;
}