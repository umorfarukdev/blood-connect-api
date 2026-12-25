import app from "./app.js";
import { connectToMongoDB } from "./config/db.js";
const port = Number(process.env.PORT) || 5000;
async function start() {
    await connectToMongoDB();
    app.listen(port, () => {
        console.log("BloodConnect API listening on port " + port);
    });
}
// On Vercel serverless, export the app and let the platform handle requests.
// For local/standalone runs, start the HTTP server.
if (!process.env.VERCEL) {
    start().catch((err) => {
        console.error("Failed to start API server:", err);
        process.exit(1);
    });
}
export default app;
