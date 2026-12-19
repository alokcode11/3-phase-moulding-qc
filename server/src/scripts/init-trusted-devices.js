import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";

let stage = "connection";

try {
    // Prevent automatic writes before checking the database.
    mongoose.set("autoCreate", false);
    mongoose.set("autoIndex", false);

    await connectDB();

    // Restrict this initialization script to development.
    stage = "development database check";

    if (mongoose.connection.name !== "moulding_qc_dev") {
        throw new Error();
    }

    // Load the model after confirming the database.
    stage = "model check";

    const { default: Device } = await import(
        "../modules/auth/trusted-device.model.js"
    );

    if (Device.collection.name !== "trusted_devices") {
        throw new Error();
    }

    // Create declared indexes without dropping existing ones.
    stage = "index creation";

    await Device.createIndexes();

    // Read the actual indexes from MongoDB.
    stage = "index verification";

    const indexes = await Device.listIndexes();

    console.table(indexes.map(i => ({
        name: i.name,
        keys: JSON.stringify(i.key),
        unique: i.unique,
        ttl: i.expireAfterSeconds,
    })));

    // Locate an index using its field definitions.
    const find = key => indexes.find(i =>
        JSON.stringify(i.key) === JSON.stringify(key)
    );

    // Verify all required indexes and critical security options.
    if (
        !find({ _id: 1 }) ||
        !find({ usedTokenHashes: 1 }) ||
        find({ tokenHash: 1 })?.unique !== true ||
        !find({ userId: 1, revokedAt: 1 }) ||
        find({ absoluteExpiresAt: 1 })?.expireAfterSeconds !== 0
    ) {
        throw new Error();
    }
    console.log("Trusted device indexes verified.");

} catch (error) {
    // Avoid printing credentials or duplicate key values.
    console.error("Failed at", stage, error.code ?? error.name);

    process.exitCode = 1;

} finally {
    // Always close the database connection.
    await mongoose.disconnect();
}