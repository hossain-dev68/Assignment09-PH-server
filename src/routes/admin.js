import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/mongo.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import {
  parseObjectId,
  serializeAdminUser,
  serializeAppointment,
  serializeService,
  serializeTransaction,
} from "../utils/serializers.js";

const router = Router();

router.use(authenticate, requireAdmin);

const statusSchema = z.object({
  status: z.enum(["confirmed", "cancelled", "completed"]),
});

const userSchema = z
  .object({
    role: z.enum(["customer", "admin"]).optional(),
    blocked: z.boolean().optional(),
  })
  .refine(
    (value) => value.role !== undefined || value.blocked !== undefined,
    "Provide a role or blocked value to update.",
  );

router.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const appointments = db.collection("appointments");
    const transactions = db.collection("transactions");
    const [totalAppointments, statusRows, totalCustomers, activeServices, totalRevenue, paidTransactions, recentAppointments] =
      await Promise.all([
        appointments.countDocuments(),
        appointments
          .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
          .toArray(),
        db.collection("user").countDocuments({ role: { $ne: "admin" } }),
        db.collection("services").countDocuments({ active: true }),
        transactions
          .aggregate([
            { $match: { status: "succeeded" } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ])
          .toArray(),
        transactions.countDocuments({ status: "succeeded" }),
        appointments.find().sort({ createdAt: -1 }).limit(5).toArray(),
      ]);

    const counts = Object.fromEntries(
      statusRows.map((row) => [row._id, row.count]),
    );

    const revenueSeries = await buildRevenueSeries(db);

    res.json({
      stats: {
        totalRevenue: (totalRevenue[0]?.total || 0) / 100,
        totalAppointments,
        pendingAppointments: counts.pending || 0,
        confirmedAppointments: counts.confirmed || 0,
        completedAppointments: counts.completed || 0,
        cancelledAppointments: counts.cancelled || 0,
        totalCustomers,
        activeServices,
        paidTransactions,
        revenueSeries,
        recentAppointments: recentAppointments.map(serializeAppointment),
      },
    });
  }),
);

async function buildRevenueSeries(db) {
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setDate(day.getDate() - offset);
    days.push(day);
  }

  const rows = await db
    .collection("transactions")
    .find(
      { status: "succeeded", createdAt: { $gte: days[0] } },
      { projection: { amount: 1, createdAt: 1 } },
    )
    .toArray();

  const byDay = {};
  for (const row of rows) {
    const key = localDateKey(row.createdAt);
    byDay[key] = (byDay[key] || 0) + Number(row.amount || 0);
  }

  return days.map((day) => {
    const key = localDateKey(day);
    return {
      date: key,
      label: day.toLocaleDateString("en-US", { weekday: "short" }),
      revenue: (byDay[key] || 0) / 100,
    };
  });
}

function localDateKey(date) {
  const value = date instanceof Date ? date : new Date(date);
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

router.get(
  "/services",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const services = await db
      .collection("services")
      .find()
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ services: services.map(serializeService), total: services.length });
  }),
);

router.get(
  "/services/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const service = await db
      .collection("services")
      .findOne({ _id: parseObjectId(req.params.id, "service ID") });

    if (!service) {
      throw new ApiError(404, "That service could not be found.");
    }

    res.json({ service: serializeService(service) });
  }),
);

router.get(
  "/appointments",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const filter = {};
    const status = req.query.status;

    if (typeof status === "string" && status) {
      if (!["pending", "confirmed", "completed", "cancelled"].includes(status)) {
        throw new ApiError(422, "Unknown appointment status.");
      }
      filter.status = status;
    }

    const appointments = await db
      .collection("appointments")
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();

    res.json({ appointments: appointments.map(serializeAppointment) });
  }),
);

router.patch(
  "/appointments/:id/status",
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = parseObjectId(req.params.id, "appointment ID");
    const { status } = req.body;

    const appointment = await db.collection("appointments").findOne({ _id: id });
    if (!appointment) {
      throw new ApiError(404, "That appointment could not be found.");
    }

    if (appointment.status === status) {
      throw new ApiError(409, `This appointment is already ${status}.`);
    }

    if (status === "confirmed" && appointment.status !== "pending") {
      throw new ApiError(409, "Only pending requests can be confirmed.");
    }

    if (status === "completed" && appointment.status !== "confirmed") {
      throw new ApiError(409, "Only confirmed appointments can be completed.");
    }

    if (status === "cancelled" && appointment.status === "completed") {
      throw new ApiError(409, "Completed appointments cannot be cancelled.");
    }

    const updated = await db.collection("appointments").findOneAndUpdate(
      { _id: id },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: "after" },
    );

    res.json({ appointment: serializeAppointment(updated) });
  }),
);

router.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const users = await db.collection("user").find().sort({ createdAt: -1 }).toArray();

    const [appointmentRows, spentRows] = await Promise.all([
      db
        .collection("appointments")
        .aggregate([{ $group: { _id: "$userId", count: { $sum: 1 } } }])
        .toArray(),
      db
        .collection("transactions")
        .aggregate([
          { $match: { status: "succeeded" } },
          { $group: { _id: "$userId", total: { $sum: "$amount" } } },
        ])
        .toArray(),
    ]);

    const appointmentsByUser = Object.fromEntries(
      appointmentRows.map((row) => [String(row._id), row.count]),
    );
    const spentByUser = Object.fromEntries(
      spentRows.map((row) => [String(row._id), row.total / 100]),
    );

    res.json({
      users: users.map((user) =>
        serializeAdminUser(user, {
          appointmentsCount: appointmentsByUser[String(user._id)] || 0,
          totalSpent: spentByUser[String(user._id)] || 0,
        }),
      ),
    });
  }),
);

router.patch(
  "/users/:id",
  validate(userSchema),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = parseObjectId(req.params.id, "user ID");
    const target = await db.collection("user").findOne({ _id: id });

    if (!target) {
      throw new ApiError(404, "That account could not be found.");
    }

    if (String(target._id) === req.user.id) {
      throw new ApiError(409, "You cannot change your own role or access.");
    }

    const update = {};

    if (req.body.role !== undefined) {
      if (target.role === "admin" && req.body.role === "customer") {
        const admins = await db.collection("user").countDocuments({ role: "admin" });
        if (admins <= 1) {
          throw new ApiError(409, "At least one administrator must remain.");
        }
      }
      update.role = req.body.role;
    }

    if (req.body.blocked !== undefined) {
      if (target.role === "admin") {
        throw new ApiError(409, "Administrator accounts cannot be suspended.");
      }
      update.blocked = req.body.blocked;
    }

    const updated = await db.collection("user").findOneAndUpdate(
      { _id: id },
      { $set: { ...update, updatedAt: new Date() } },
      { returnDocument: "after" },
    );

    if (update.blocked === true) {
      await db
        .collection("session")
        .deleteMany({ $or: [{ userId: id }, { userId: String(id) }] });
    }

    const [appointmentsCount, spent] = await Promise.all([
      db.collection("appointments").countDocuments({ userId: id }),
      db
        .collection("transactions")
        .aggregate([
          { $match: { userId: id, status: "succeeded" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ])
        .toArray(),
    ]);

    res.json({
      user: serializeAdminUser(updated, {
        appointmentsCount,
        totalSpent: (spent[0]?.total || 0) / 100,
      }),
    });
  }),
);

router.get(
  "/transactions",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const transactions = await db
      .collection("transactions")
      .find()
      .sort({ createdAt: -1 })
      .limit(1000)
      .toArray();

    res.json({ transactions: transactions.map(serializeTransaction) });
  }),
);

export default router;
