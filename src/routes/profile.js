import { Router } from "express";
import { getDb } from "../db/mongo.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
import {
  parseObjectId,
  serializeAdminUser,
  serializeAppointment,
  todayIso,
} from "../utils/serializers.js";

const router = Router();

router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const userId = parseObjectId(req.user.id, "user ID");
    const today = todayIso();

    const [appointments, spent] = await Promise.all([
      db
        .collection("appointments")
        .find({ userId })
        .sort({ date: 1, time: 1 })
        .toArray(),
      db
        .collection("transactions")
        .aggregate([
          { $match: { userId, status: "succeeded" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ])
        .toArray(),
    ]);

    const upcoming = appointments.filter(
      (item) => item.status === "confirmed" && item.date >= today,
    );

    const nextAppointment =
      upcoming.sort((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
      )[0] || null;

    res.json({
      user: serializeAdminUser(req.userDoc, {
        appointmentsCount: appointments.length,
        totalSpent: (spent[0]?.total || 0) / 100,
      }),
      stats: {
        totalAppointments: appointments.length,
        upcoming: upcoming.length,
        pending: appointments.filter((item) => item.status === "pending").length,
        confirmed: appointments.filter((item) => item.status === "confirmed")
          .length,
        completed: appointments.filter((item) => item.status === "completed")
          .length,
        cancelled: appointments.filter((item) => item.status === "cancelled")
          .length,
        totalSpent: (spent[0]?.total || 0) / 100,
        nextAppointment: nextAppointment
          ? serializeAppointment(nextAppointment)
          : null,
      },
    });
  }),
);

export default router;
