import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { env } from "./config/env.js";
import servicesRouter from "./routes/services.js";
import appointmentsRouter from "./routes/appointments.js";
import paymentsRouter from "./routes/payments.js";
import adminRouter from "./routes/admin.js";
import profileRouter from "./routes/profile.js";
import uploadsRouter from "./routes/uploads.js";
import { errorHandler, notFound } from "./middleware/error.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = new Set(env.clientOrigins);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 86400,
    }),
  );

  // Stripe signs the raw request body, so this route must be registered first.
  app.use(
    "/payments/webhook",
    express.raw({ type: "application/json" }),
    paymentsRouter,
  );

  app.use(express.json({ limit: "8mb" }));
  app.use(express.urlencoded({ extended: true, limit: "8mb" }));

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.nodeEnv === "production" ? 600 : 5000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many requests. Please slow down and try again." },
  });

  app.use(limiter);

  app.get("/", (_req, res) => {
    res.json({
      status: "ok",
      service: "SalonBook API",
      time: new Date().toISOString(),
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "healthy" });
  });

  app.use("/services", servicesRouter);
  app.use("/appointments", appointmentsRouter);
  app.use("/payments", paymentsRouter);
  app.use("/admin", adminRouter);
  app.use("/me", profileRouter);
  app.use("/uploads", uploadsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export default createApp();
