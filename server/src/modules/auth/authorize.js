// Mount after requireAuth, which refreshes req.user from the database.
export function requireRole(...allowed) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ success: false });
        if (!allowed.includes(req.user.role)) {
            return res.status(403).json({ success: false });
        }
        return next();
    };
}
