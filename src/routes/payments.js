import { Router } from "express";
import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { env, isStripeConfigured } from "../config/env.js";
import { getDb } from "../db/mongo.js";
import { authenticate, roleGuard } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import {
  parseObjectId,
  serializeTransaction,
} from "../utils/serializers.js";

const router = Router();

let stripe = null;

function getStripe() {
  if (!env.stripeSecretKey) {
    throw new ApiError(
      503,
      "Online payments are not configured yet. Please contact the salon.",
    );
  }

  if (!stripe) {
    stripe = new Stripe(env.stripeSecretKey);
  }

  return stripe;
}

router.post(
  "/checkout/:appointmentId",
  authenticate,
  roleGuard("customer"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const appointmentId = parseObjectId(req.params.appointmentId, "appointment ID");
    const userId = parseObjectId(req.user.id, "user ID");

    const appointment = await db
      .collection("appointments")
      .findOne({ _id: appointmentId });

    if (!appointment || String(appointment.userId) !== String(userId)) {
      throw new ApiError(404, "That appointment could not be found.");
    }

    if (appointment.status !== "confirmed") {
      throw new ApiError(
        409,
        "This appointment must be confirmed by the salon before you can pay.",
      );
    }

    if (appointment.paymentStatus === "paid") {
      throw new ApiError(409, "This appointment has already been paid.");
    }

    if (appointment.paymentStatus === "refunded") {
      throw new ApiError(409, "This appointment has already been refunded.");
    }

    if (!isStripeConfigured) {
      throw new ApiError(
        503,
        "Online payments are not configured yet. Please contact the salon to pay in person.",
      );
    }

    const amount = Math.round(Number(appointment.servicePrice || 0) * 100);

    if (amount < 50) {
      throw new ApiError(422, "This appointment total is too low to pay online.");
    }

    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      client_reference_id: String(appointment._id),
      customer_email: req.user.email,
      metadata: {
        appointmentId: String(appointment._id),
        userId: String(userId),
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: env.stripeCurrency,
            unit_amount: amount,
            product_data: {
              name: appointment.serviceName,
              description: `SalonBook appointment on ${appointment.date} at ${appointment.time}`,
            },
          },
        },
      ],
      success_url: `${env.clientUrl}/dashboard/appointments?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.clientUrl}/dashboard/appointments?payment=cancelled`,
    });

    await db.collection("appointments").updateOne(
      { _id: appointment._id },
      {
        $set: {
          stripeSessionId: session.id,
          updatedAt: new Date(),
        },
      },
    );

    res.json({ url: session.url, sessionId: session.id });
  }),
);

router.get(
  "/session/:sessionId",
  authenticate,
  roleGuard("customer"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const userId = parseObjectId(req.user.id, "user ID");

    const appointment = await db.collection("appointments").findOne({
      stripeSessionId: req.params.sessionId,
    });

    if (!appointment || String(appointment.userId) !== String(userId)) {
      throw new ApiError(404, "That payment session could not be found.");
    }

    let paymentStatus = appointment.paymentStatus || "unpaid";

    if (paymentStatus !== "paid") {
      const transaction = await db
        .collection("transactions")
        .findOne({ stripeSessionId: req.params.sessionId, status: "succeeded" });

      if (transaction) paymentStatus = "paid";
    }

    res.json({ paymentStatus, status: appointment.status });
  }),
);

router.get(
  "/my",
  authenticate,
  roleGuard("customer"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const transactions = await db
      .collection("transactions")
      .find({ userId: parseObjectId(req.user.id, "user ID") })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ transactions: transactions.map(serializeTransaction) });
  }),
);

/**
 * Stripe webhook. This is the only route that may mark an appointment as paid.
 * It must receive the unparsed request body, so it is mounted before express.json().
 */
router.post(
  "/webhook",
  asyncHandler(async (req, res) => {
    if (!isStripeConfigured) {
      throw new ApiError(503, "Stripe webhooks are not configured.");
    }

    const signature = req.headers["stripe-signature"];
    if (!signature) {
      throw new ApiError(400, "Missing Stripe signature.");
    }

    let event;
    try {
      event = getStripe().webhooks.constructEvent(
        req.body,
        signature,
        env.stripeWebhookSecret,
      );
    } catch (error) {
      console.warn("Stripe webhook signature verification failed:", error.message);
      throw new ApiError(400, "Invalid Stripe signature.");
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      if (session.payment_status === "paid") {
        await recordSuccessfulPayment(session);
      }
    }

    res.json({ received: true });
  }),
);

async function recordSuccessfulPayment(session) {
  const appointmentId = session.metadata?.appointmentId;
  const db = await getDb();

  let appointment = null;

  if (appointmentId) {
    try {
      appointment = await db
        .collection("appointments")
        .findOne({ _id: new ObjectId(appointmentId) });
    } catch {
      appointment = null;
    }
  }

  if (!appointment) {
    appointment = await db
      .collection("appointments")
      .findOne({ stripeSessionId: session.id });
  }

  if (!appointment) {
    console.warn("Stripe webhook: appointment not found for session", session.id);
    return;
  }

  const paidAt = new Date();

  await db.collection("appointments").updateOne(
    { _id: appointment._id },
    {
      $set: {
        paymentStatus: "paid",
        paidAt,
        stripeSessionId: session.id,
        updatedAt: paidAt,
      },
    },
  );

  await db.collection("transactions").updateOne(
    { stripeSessionId: session.id },
    {
      $setOnInsert: {
        appointmentId: appointment._id,
        serviceName: appointment.serviceName,
        userId: appointment.userId,
        userName: appointment.userName,
        userEmail: appointment.userEmail,
        amount: Number(session.amount_total || 0),
        currency: session.currency || env.stripeCurrency,
        status: "succeeded",
        stripeSessionId: session.id,
        paymentIntentId: String(session.payment_intent || ""),
        createdAt: paidAt,
      },
    },
    { upsert: true },
  );
}

export default router;
