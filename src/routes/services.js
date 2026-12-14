import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/mongo.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import {
  parseObjectId,
  serializeService,
} from "../utils/serializers.js";

const router = Router();

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Please enter a service name.").max(80),
  category: z.string().trim().min(2, "Please choose a category.").max(40),
  description: z
    .string()
    .trim()
    .min(10, "Please add a short description of the service.")
    .max(1200),
  price: z.coerce
    .number()
    .min(0, "Price cannot be negative.")
    .max(100000, "That price is too high."),
  duration: z.coerce
    .number()
    .int("Duration must be a whole number of minutes.")
    .min(15, "Duration must be at least 15 minutes.")
    .max(480, "Duration cannot exceed 8 hours."),
  image: z.string().trim().max(1000).optional().default(""),
  featured: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
});

const updateServiceSchema = serviceSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update.",
);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serviceSort(sort) {
  switch (sort) {
    case "price-asc":
    case "price_asc":
      return { price: 1, name: 1 };
    case "price-desc":
    case "price_desc":
      return { price: -1, name: 1 };
    case "name":
      return { name: 1 };
    case "oldest":
      return { createdAt: 1 };
    case "featured":
      return { featured: -1, createdAt: -1 };
    default:
      return { featured: -1, createdAt: -1 };
  }
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const { search = "", category = "", sort = "", featured } = req.query;
    const filter = { active: true };

    if (typeof search === "string" && search.trim()) {
      filter.name = { $regex: escapeRegex(search.trim()), $options: "i" };
    }

    if (typeof category === "string" && category.trim() && category !== "All") {
      filter.category = {
        $regex: `^${escapeRegex(category.trim())}$`,
        $options: "i",
      };
    }

    if (featured === "true") {
      filter.featured = true;
    }

    const services = await db
      .collection("services")
      .find(filter)
      .sort(serviceSort(typeof sort === "string" ? sort : ""))
      .limit(200)
      .toArray();

    res.json({
      services: services.map(serializeService),
      total: services.length,
    });
  }),
);

router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const categories = await db
      .collection("services")
      .aggregate([
        { $match: { active: true } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray();

    res.json({
      categories: categories.map((item) => ({
        name: item._id,
        count: item.count,
      })),
    });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const service = await db
      .collection("services")
      .findOne({ _id: parseObjectId(req.params.id, "service ID"), active: true });

    if (!service) {
      throw new ApiError(404, "That service could not be found.");
    }

    res.json({ service: serializeService(service) });
  }),
);

router.post(
  "/",
  authenticate,
  requireAdmin,
  validate(serviceSchema),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const now = new Date();
    const service = {
      ...req.body,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection("services").insertOne(service);

    res.status(201).json({
      service: serializeService({ ...service, _id: result.insertedId }),
    });
  }),
);

router.patch(
  "/:id",
  authenticate,
  requireAdmin,
  validate(updateServiceSchema),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = parseObjectId(req.params.id, "service ID");

    const result = await db.collection("services").findOneAndUpdate(
      { _id: id },
      { $set: { ...req.body, updatedAt: new Date() } },
      { returnDocument: "after" },
    );

    if (!result) {
      throw new ApiError(404, "That service could not be found.");
    }

    res.json({ service: serializeService(result) });
  }),
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = parseObjectId(req.params.id, "service ID");

    const upcoming = await db.collection("appointments").countDocuments({
      serviceId: id,
      status: { $in: ["pending", "confirmed"] },
    });

    if (upcoming > 0) {
      throw new ApiError(
        409,
        "This service has upcoming appointments. Mark it inactive instead of deleting it.",
      );
    }

    const result = await db.collection("services").deleteOne({ _id: id });

    if (!result.deletedCount) {
      throw new ApiError(404, "That service could not be found.");
    }

    res.json({ message: "Service deleted." });
  }),
);

export default router;
