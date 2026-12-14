import { MongoClient } from "mongodb";
import { env } from "../config/env.js";

const client = new MongoClient(env.mongoUri, {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 15000,
});

let connected = false;

export async function connectToDatabase() {
  if (!connected) {
    await client.connect();
    connected = true;
    console.log("Connected to MongoDB");
  }

  return client.db(env.databaseName);
}

export async function getDb() {
  return connectToDatabase();
}

export async function closeDatabase() {
  if (connected) {
    await client.close();
    connected = false;
  }
}

const indexes = [
  { collection: "services", keys: { active: 1, createdAt: -1 } },
  { collection: "services", keys: { category: 1 } },
  { collection: "services", keys: { name: 1 } },
  { collection: "appointments", keys: { userId: 1, createdAt: -1 } },
  { collection: "appointments", keys: { status: 1 } },
  { collection: "appointments", keys: { paymentStatus: 1 } },
  { collection: "appointments", keys: { stripeSessionId: 1 }, unique: true, sparse: true },
  { collection: "transactions", keys: { userId: 1, createdAt: -1 } },
  { collection: "transactions", keys: { stripeSessionId: 1 }, unique: true },
];

export async function ensureIndexes() {
  const db = await connectToDatabase();

  for (const index of indexes) {
    try {
      await db.collection(index.collection).createIndex(index.keys, {
        unique: Boolean(index.unique),
        sparse: Boolean(index.sparse),
        background: true,
      });
    } catch (error) {
      // Existing databases may already have conflicting indexes. Log and keep going.
      console.warn(
        `Could not create index on ${index.collection}:`,
        error?.message || error,
      );
    }
  }
}
