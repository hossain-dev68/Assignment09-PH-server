import { createApp } from "./src/app.js";
import { assertEnv, env } from "./src/config/env.js";
import {
  closeDatabase,
  connectToDatabase,
  ensureIndexes,
} from "./src/db/mongo.js";

async function start() {
  assertEnv();
  await connectToDatabase();
  await ensureIndexes();

  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`SalonBook API listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully…`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((error) => {
  console.error("Failed to start SalonBook API:", error);
  process.exit(1);
});
