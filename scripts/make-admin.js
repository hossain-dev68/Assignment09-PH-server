import { closeDatabase, connectToDatabase } from "../src/db/mongo.js";

async function makeAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();

  if (!email) {
    console.error("Usage: npm run make-admin -- admin@example.com");
    process.exitCode = 1;
    return;
  }

  const db = await connectToDatabase();
  const result = await db
    .collection("user")
    .updateOne(
      { email },
      { $set: { role: "admin", blocked: false, updatedAt: new Date() } },
    );

  if (!result.matchedCount) {
    console.error(
      `No account found for ${email}. Register the account on the site first.`,
    );
    process.exitCode = 1;
  } else {
    console.log(`${email} is now an administrator.`);
  }

  await closeDatabase();
}

makeAdmin().catch(async (error) => {
  console.error("Could not promote account:", error);
  process.exitCode = 1;
  await closeDatabase();
});
