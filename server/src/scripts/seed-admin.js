import "dotenv/config";
import mongoose from "mongoose"

import connectDB from "../config/db.js"
import User from "../modules/users/user.model.js"
import { ROLES } from "../constants/roles.js"
import { hashPassword } from "../utils/password.js"

async function seedAdmin() {
    try {
        //Read super admin details from environment variables 
        const name = process.env.SEED_ADMIN_NAME?.trim();

        const employeeCode = process.env.SEED_ADMIN_EMPLOYEE_CODE?.trim().toUpperCase();

        const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();

        const password = process.env.SEED_ADMIN_PASSWORD;

        // ensure all details required
        if (!name || !employeeCode || !email || !password) {
            throw new Error("Missing super admin environment variables");
        }

        if (!/^[^\s@]+@pgel\.in$/.test(email)) {
            throw new Error("Only @pgel.in emails are allowed");
        }

        mongoose.set("autoCreate", false);
        mongoose.set("autoIndex", false);

        await connectDB();

        // prevent accidental execution
        if (mongoose.connection.name !== "moulding_qc_dev") {
    throw new Error(
        "Admin seeding is allowed only in development database"
    );
}

        // Email or employee code already exits 
        const existingUser = await User.findOne({
            $or: [{ email }, { employeeCode }]
        });

        if (existingUser) {
            if (existingUser.email === email && existingUser.employeeCode === employeeCode && existingUser.role === ROLES.SUPER_ADMIN) {
                console.log("Super Admin already exists.");
                return;
            }

            throw new Error("Email or employee code is already registered");
        }
        const passwordHash = await hashPassword(password);

        // Create the first super Admin account 
        const admin = await User.create({ name, employeeCode, email, passwordHash, role: ROLES.SUPER_ADMIN, designation: "Super Admin", assignedLocations: [], assignedPlants: [], isActive: true, createdBy: null });


        console.log("Super Admin created suceesfully.");
        console.log("User ID:", admin._id);
        console.log("Role:", admin.role);


    } catch(error) {
        if(error.code === 11000) {
            console.error("Duplicate email or employee code.");
        }
        else if(error.name === "ValidationError") {
            console.error("Invalid user details. Check admin configuration.");
        }
        else if(error.name === "MongooseServerSelectionError") {
            console.error("Unable to connect to MongoDB. Check network and IP access.");
        }
        else if (error.name === "MongoServerError") {
            console.error("MongoDb operation failed. Error code:", error.code);
        }
        else  {
            console.error("Admin seed failed:", error.name);
        }

        process.exitCode = 1;
    } 
    finally {
        await mongoose.disconnect();
    }

}

seedAdmin();