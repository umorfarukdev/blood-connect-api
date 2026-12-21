// One-off helper: sets the Better Auth `role` field for a user by email.
// Usage: npx tsx scripts/set-user-role.ts <email> <role>
import "dotenv/config";
import { MongoClient } from "mongodb";

const [email, role] = process.argv.slice(2);
if (!email || !role) {
  console.error("Usage: npx tsx scripts/set-user-role.ts <email> <role>");
  process.exit(1);
}

const client = new MongoClient(process.env.MONGODB_URI as string);
try {
  await client.connect();
  const db = client.db("blood_donationDB");
  const result = await db
    .collection("user")
    .updateOne({ email }, { $set: { role, updatedAt: new Date() } });
  console.log(
    `matched=${result.matchedCount} modified=${result.modifiedCount} -> ${email} is now "${role}"`,
  );
} finally {
  await client.close();
}
