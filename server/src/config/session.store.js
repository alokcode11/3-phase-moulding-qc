import MongoStore from "connect-mongo"

// Call only after Mongoose has connected. 
export async function createSessionStore(connection) {
    //Ensure mongoDB is connected.
    if (connection?.readyState !== 1) {
        throw new Error("MongoDB must be connected before session setup");
    }

    // Reuse the existing mongoDB client.
    const client = connection.getClient();

    const dbName = connection.name;

    const collectionName = "sessions";

    // Wait for the expiry index so startup can catch errors.
    await client.db(dbName).collection(collectionName).createIndex(
        { expires: 1 },
        { expireAfterSeconds: 0 }
    );

    //Create the MongoDB session store.
    return MongoStore.create({
        client,
        dbName,
        collectionName,

        //MongoDB handles expiry through the index above 
        autoRemove: "disabled",
    });
}