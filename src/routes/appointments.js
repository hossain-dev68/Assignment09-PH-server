import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/mongo.js";
import { authenticate, roleGuard } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import {
  parseObjectId,
  serializeAppointment,
  todayIso,
} from "../utils/serializers.js";

const router = Router();

const createSchema = z.object({
  serviceId: z.string().trim().min(1, "Choose a service."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid appointment date."),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Choose a valid appointment time."),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer.")
    .optional()
    .default(""),
});

function assertFutureSlot(date, time) {
  if (date < todayIso()) {
    throw new ApiError(422, "Please choose a date in the future.");
  }

  const [hours, minutes] = time.split(":").map(Number);
  const minutesOfDay = hours * 60 + minutes;

  if (hours < 8 || hours > 19 || (minutes !== 0 && minutes !== 30)) {
    throw new ApiError(422, "Please choose a time between 8:00 AM and 7:30 PM.");
  }

  if (date === todayIso()) {
    const now = new Date();
    if (minutesOfDay <= now.getHours() * 60 + now.getMinutes()) {
      throw new ApiError(422, "That time has already passed today.");
    }
  }
}

router.post(
  "/",
  authenticate,
  roleGuard("customer"),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const { serviceId, date, time, notes } = req.body;

    assertFutureSlot(date, time);

    const service = await db
      .collection("services")
      .findOne({ _id: parseObjectId(serviceId, "service ID"), active: true });

    if (!service) {
      throw new ApiError(404, "That service is no longer available.");
    }

    const clash = await db.collection("appointments").findOne({
      serviceId: service._id,
      date,
      time,
      status: { $in: ["pending", "confirmed"] },
    });

    if (clash) {
      throw new ApiError(
        409,
        "That time has just been taken for this service. Please choose another slot.",
      );
    }

    const now = new Date();
    const appointment = {
      serviceId: service._id,
      serviceName: service.name,
      serviceCategory: service.category || "",
      serviceImage: service.image || "",
      servicePrice: Number(service.price || 0),
      serviceDuration: Number(service.duration || 0),
      userId: parseObjectId(req.user.id, "user ID"),
      userName: req.user.name,
      userEmail: req.user.email,
      date,
      time,
      notes,
      status: "pending",
      paymentStatus: "unpaid",
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    };

    const result = await db.collection("appointments").insertOne(appointment);

    res.status(201).json({
      appointment: serializeAppointment({
        ...appointment,
        _id: result.insertedId,
      }),
    });
  }),
);

router.get(
  "/my",
  authenticate,
  roleGuard("customer"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const appointments = await db
      .collection("appointments")
      .find({ userId: parseObjectId(req.user.id, "user ID") })
      .sort({ date: -1, time: -1 })
      .toArray();

    res.json({ appointments: appointments.map(serializeAppointment) });
  }),
);

router.patch(
  "/:id/cancel",
  authenticate,
  roleGuard("customer"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = parseObjectId(req.params.id, "appointment ID");
    const userId = parseObjectId(req.user.id, "user ID");

    const appointment = await db.collection("appointments").findOne({ _id: id });

    if (!appointment || String(appointment.userId) !== String(userId)) {
      throw new ApiError(404, "That appointment could not be found.");
    }

    if (appointment.status !== "pending") {
      throw new ApiError(
        409,
        appointment.status === "cancelled"
          ? "This appointment is already cancelled."
          : "Only pending requests can be cancelled. Please call the salon instead.",
      );
    }

    const updated = await db.collection("appointments").findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() } },
      { returnDocument: "after" },
    );

    if (!updated) {
      throw new ApiError(409, "This appointment could not be cancelled.");
    }

    res.json({ appointment: serializeAppointment(updated) });
  }),
);

export default router;
