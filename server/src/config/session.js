// Build options without connecting to MongoDB during imports 
export function buildSessionOptions(store, env = process.env) {
    const secret = env.SESSION_SECRET;

    // Validate the session secret before starting the application
    if (typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret)) {
        throw new Error("Missing or invalid SESSION_SECRET");
    }

    // Prevent accidental fallback to the default memory store.
    if (!store) {
        throw new Error("Session store is required");
    }

    // Keep the standard login cookie short-lived.
    const minutes = env.SESSION_COOKIE_MINUTES ?? "30";

    if (!/^[1-9][0-9]*$/.test(minutes) || Number(minutes) > 60) {
        throw new Error("SESSION_COOKIE_MINUTES must be 1 to 60");
    }

    return {
        name: "moulding.sid",

        secret,

        store,

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,

            sameSite: "lax",

            // Allow HTTP only for local development
            secure: env.NODE_ENV !== "development",

            // Convert minutes to milliseconds.
            maxAge: Number(minutes) * 60000,
        },
    };
}