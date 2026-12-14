import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { getDb } from "../db/mongo.js";
import { ApiError } from "../utils/http.js";
import { optionalObjectId, serializeUser } from "../utils/serializers.js";

if (!env.mongoUri && env.nodeEnv !== "test") {
  console.warn("MONGODB_URI is not configured. Database requests will fail.");
}

let jwks = null;

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.jwksUrl));
  }
  return jwks;
}

async function readToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = await readToken(req);
    if (!token) {
      throw new ApiError(401, "Please sign in to continue.");
    }

    let payload;
    try {
      ({ payload } = await jwtVerify(token, getJwks(), {
        issuer: env.jwtIssuer,
        audience: env.jwtAudience,
      }));
    } catch {
      throw new ApiError(401, "Your session is invalid or has expired.");
    }

    const userId = optionalObjectId(payload.sub);
    if (!userId) {
      throw new ApiError(401, "Your session is invalid or has expired.");
    }

    const db = await getDb();
    const user = await db.collection("user").findOne({ _id: userId });
    if (!user) {
      throw new ApiError(401, "This account no longer exists.");
    }

    if (user.blocked) {
      throw new ApiError(
        403,
        "This account has been suspended. Please contact the salon for help.",
      );
    }

    req.user = serializeUser(user);
    req.userDoc = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== "admin") {
    return next(
      new ApiError(403, "Administrator access is required for this action."),
    );
  }
  next();
}

export function roleGuard(role) {
  return (req, _res, next) => {
    if (req.user?.role !== role) {
      return next(
        new ApiError(403, `This action requires a ${role} account.`),
      );
    }
    next();
  };
}
