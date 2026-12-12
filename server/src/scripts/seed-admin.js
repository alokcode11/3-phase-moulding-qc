import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import User from "../modules/users/user.model.js";
import { ROLES } from "../constants/roles.js";
import { hashPassword } from "../utils/password.js";

async function seedAdmin() {
    try {
        // Read Super Admin details from environment variables.
        const name = process.env.SEED_ADMIN_NAME?.trim();

        const employeeCode = process.env
            .SEED_ADMIN_EMPLOYEE_CODE?.trim().toUpperCase();

        const email = process.env
            .SEED_ADMIN_EMAIL?.trim().toLowerCase();

        const password = process.env.SEED_ADMIN_PASSWORD;

        // Ensure all required details are provided.
        if (!name || !employeeCode || !email || !password) {
            throw new Error(
                "Missing super admin environment variables"
            );
        }

        // Validate company email domain.
        if (!/^[^\s@]+@pgel\.in$/.test(email)) {
            throw new Error("Only @pgel.in emails are allowed");
        }

        mongoose.set("autoCreate", false);
        mongoose.set("autoIndex", false);

        await connectDB();

        // Prevent accidental execution on production database.
        if (mongoose.connection.name !== "moulding_qc_dev") {
            throw new Error(
                "Admin seeding is allowed only in development database"
            );
        }

        

        // Ensure unique email and employee code indexes exist.
        await User.createIndexes();

        

        // Check if email or employee code already exists.
        const existingUser = await User.findOne({
            $or: [{ email }, { employeeCode }]
        });

        if (existingUser) {
            if (
                existingUser.email === email &&
                existingUser.employeeCode === employeeCode &&
                existingUser.role === ROLES.SUPER_ADMIN
            ) {
                console.log("Super Admin already exists.");
                return;
            }

            throw new Error(
                "Email or employee code is already registered"
            );
        }

        // Hash the password before storing it.
        const passwordHash = await hashPassword(password);

        // Create the Super Admin account.
        const admin = await User.create({
            name,
            employeeCode,
            email,
            passwordHash,
            role: ROLES.SUPER_ADMIN,
            designation: "Super Admin",
            assignedLocations: [],
            assignedPlants: [],
            isActive: true,
            createdBy: null
        });

        console.log("Super Admin created successfully.");
        console.log("User ID:", admin._id);
        console.log("Role:", admin.role);

    } catch (error) {

        if (error.code === 11000) {
            console.error("Duplicate email or employee code.");

        } else if (error.name === "ValidationError") {
            console.error(
                "Invalid user details. Check admin configuration."
            );

        } else if (
            error.name === "MongooseServerSelectionError"
        ) {
            console.error(
                "Unable to connect to MongoDB. Check network and IP access."
            );

        } else if (error.name === "MongoServerError") {
            console.error(
                "MongoDB operation failed. Error code:",
                error.code
            );

        } else {
            console.error("Admin seed failed:", error.name);

            // Display only known, safe validation messages.
            const safeMessages = [
                "Missing super admin environment variables",
                "Only @pgel.in emails are allowed",
                "MONGO_URI is missing",
                "Admin seeding is allowed only in development database",
                "Email or employee code is already registered",
                "Password must contain 6 to 128 characters"
            ];

            if (safeMessages.includes(error.message)) {
                console.error("Error reason:", error.message);
            }
        }

        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
}

seedAdmin();