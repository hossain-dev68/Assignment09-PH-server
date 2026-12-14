import { ApiError } from "../utils/http.js";

export function notFound(req, _res, next) {
  next(new ApiError(404, `No route matches ${req.method} ${req.originalUrl}.`));
}

export function errorHandler(error, _req, res, _next) {
  if (res.headersSent) return;

  if (error instanceof ApiError) {
    return res.status(error.status).json({
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "The request body contains invalid JSON.",
    });
  }

  if (error?.code === 11000) {
    return res.status(409).json({ message: "That record already exists." });
  }

  console.error("Unhandled API error:", error);

  return res.status(500).json({
    message: "Something went wrong on our side. Please try again.",
  });
}
