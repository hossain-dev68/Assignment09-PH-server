import "dotenv/config";

function list(value, fallback = "") {
  return (value || fallback)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 8000),
  clientOrigins: list(
    process.env.CLIENT_URLS || process.env.CLIENT_URL,
    "http://localhost:3000",
  ),
  mongoUri: process.env.MONGODB_URI || "",
  databaseName: process.env.DATABASE_NAME || "booking-salon",
  jwtIssuer: process.env.JWT_ISSUER || "salonbook",
  jwtAudience: process.env.JWT_AUDIENCE || "salonbook-api",
  jwksUrl:
    process.env.JWKS_URL ||
    `${list(process.env.CLIENT_URL, "http://localhost:3000")[0]}/api/auth/jwks`,
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  stripeCurrency: process.env.STRIPE_CURRENCY || "usd",
  imgbbApiKey: process.env.IMGBB_API_KEY || "",
  clientUrl: list(process.env.CLIENT_URL, "http://localhost:3000")[0],
};

export function assertEnv() {
  if (!env.mongoUri) {
    throw new Error(
      "MONGODB_URI is missing. Copy .env.example to .env and fill it in.",
    );
  }
}

export const isStripeConfigured = Boolean(
  env.stripeSecretKey && env.stripeWebhookSecret,
);

export const isImgbbConfigured = Boolean(env.imgbbApiKey);
