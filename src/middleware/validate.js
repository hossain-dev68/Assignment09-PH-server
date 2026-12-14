import { ApiError } from "../utils/http.js";

export function validate(schema, source = "body") {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));

      return next(
        new ApiError(422, details[0]?.message || "Please check your input.", details),
      );
    }

    req[source] = result.data;
    next();
  };
}
