import { MongoClient } from 'mongodb';
import "dotenv/config";
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
    throw new Error("MONGODB_URI is not configured.");
}
export const client = new MongoClient(mongoUri);
let connectPromise = null;
export async function connectToMongoDB() {
    if (!connectPromise) {
        connectPromise = client.connect().then((connectedClient) => {
            console.log("You successfully connected to MongoDB!");
            return connectedClient;
        }).catch((err) => {
            // Allow retry on next request if the initial connect fails.
            connectPromise = null;
            throw err;
        });
    }
    return connectPromise;
}
export const db = client.db("blood_donationDB");
// Call this only when your application terminates
export async function disconnectFromMongoDB() {
    await client.close();
    connectPromise = null;
}
