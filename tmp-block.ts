import "dotenv/config";
const { db } = await import("./src/config/db.ts");
const r = await db.collection("user").updateOne({ email: "pay.blocked.test@example.com" }, { $set: { status: "blocked" } });
console.log("blocked matched:", r.matchedCount, "modified:", r.modifiedCount);
