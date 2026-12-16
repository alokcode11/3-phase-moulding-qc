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

            // Cookie lifetime of 30 minutes.
            maxAge: 30 * 60 * 1000,
        },
    };
}