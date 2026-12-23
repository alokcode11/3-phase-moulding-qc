import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import User from "../users/user.model.js";
import { requireAuth } from "./auth.middleware.js";
import { requireRole } from "./authorize.js";
import { listDevices, revokeOwnedDevice, revokeAllDevices } from "./admin-device.service.js";

const router = Router();
const path = "/:userId/devices";
const objectId = /^[a-f0-9]{24}$/i;

router.use(requireAuth, requireRole(ROLES.SUPER_ADMIN));

async function validateTarget(req, res, next) {
    if (req.method === "POST" && req.get("X-QC-Request") !== "1") {
        return res.status(403).json({ success: false });
    }

    const { userId, deviceId } = req.params;
    if (!objectId.test(userId) || (deviceId !== undefined && !objectId.test(deviceId))) {
        return res.status(400).json({ success: false, message: "Invalid identifier." });
    }

    if (!await User.exists({ _id: userId })) {
        return res.status(404).json({ success: false, message: "Employee not found." });
    }
    return next();
}

router.get(path, validateTarget, async (req, res) => {
    const devices = await listDevices(req.params.userId);
    return res.json({ success: true, devices });
});

router.post(path + "/:deviceId/revoke", validateTarget, async (req, res) => {
    const { userId, deviceId } = req.params;
    if (!await revokeOwnedDevice(userId, deviceId)) {
        return res.status(404).json({ success: false, message: "Device not found." });
    }
    return res.status(204).end();
});

router.post(path + "/revoke-all", validateTarget, async (req, res) => {
    await revokeAllDevices(req.params.userId);
    return res.status(204).end();
});

router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error instanceof URIError ? 400 : 500;
    return res.status(status).json({ success: false, message: "Unable to process device request." });
});

export default router;
