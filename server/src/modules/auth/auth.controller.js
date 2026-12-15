import { success, ZodError } from "zod"
import { authenticateUser } from "./auth.service.js"

export async function login(req, res) {
    //keep authentication response out of caches 
    res.set("Cache-control", "no-store");


    try {
        // Validate credentials and authenticate the user.
        const user = await authenticateUser(req.body);

        // reject invalid credentials or inactive account 
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password.",
            });
        }

        // Only verify credentials.
        // session creation will be implemented seperately 
        return res.status(200).json({
            success: true,
            user,
        });
    } catch (error) {
        // handle invalid login input 
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid login input.",
            });
        }

        //Never expose db errors or credentials to the client.
        return res.status(500).json({
            success: false,
            message: "Unable to process login."
        });
    }
}