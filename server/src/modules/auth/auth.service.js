import User from "../users/user.model.js";
import { verifyPassword } from "../../utils/password.js";
import { loginSchema } from "./auth.validation.js";

const dummy = [
    "scrypt-v1",
    "0".repeat(32),
    "0".repeat(128),
].join(":");

export async function authenticateUser(input) {
    // Validate and normalize login credentials
    const { email, password } = loginSchema.parse(input);

    // Retrieve only the required user fields.
    const user = await User.findOne({ email }).select("name role isActive +passwordHash +authVersion").lean();

    const matches = await verifyPassword(
        password,
        user?.passwordHash ?? dummy
    );

    if (!matches || user?.isActive !== true) {
        return null;
    }
    // Keep the version used for this password check out of the public profile.
    return {
        authVersion: user.authVersion ?? 0,
        user: {
            id: String(user._id),
            name: user.name,
            role: user.role,
        },
    };
}
