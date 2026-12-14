import { ObjectId } from "mongodb";
import { ApiError } from "./http.js";

export function parseObjectId(value, label = "ID") {
  if (!value || !ObjectId.isValid(String(value))) {
    throw new ApiError(400, `Invalid ${label}.`);
  }

  return new ObjectId(String(value));
}

export function optionalObjectId(value) {
  if (!value) return null;
  try {
    return new ObjectId(String(value));
  } catch {
    return null;
  }
}

export function serializeUser(user) {
  if (!user) return null;

  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email || "",
    image: user.image || null,
    phone: user.phone || "",
    role: user.role === "admin" ? "admin" : "customer",
    blocked: Boolean(user.blocked),
    createdAt: toIso(user.createdAt),
  };
}

export function serializeAdminUser(user, extra = {}) {
  return {
    ...serializeUser(user),
    appointmentsCount: Number(extra.appointmentsCount || 0),
    totalSpent: Number(extra.totalSpent || 0),
  };
}

export function serializeService(service) {
  return {
    id: String(service._id),
    name: service.name,
    category: service.category,
    description: service.description,
    price: Number(service.price || 0),
    duration: Number(service.duration || 0),
    image: service.image || "",
    featured: Boolean(service.featured),
    active: service.active !== false,
    createdAt: toIso(service.createdAt),
    updatedAt: toIso(service.updatedAt),
  };
}

export function serializeAppointment(appointment) {
  return {
    id: String(appointment._id),
    serviceId: String(appointment.serviceId),
    serviceName: appointment.serviceName || "",
    serviceCategory: appointment.serviceCategory || "",
    serviceImage: appointment.serviceImage || "",
    servicePrice: Number(appointment.servicePrice || 0),
    serviceDuration: Number(appointment.serviceDuration || 0),
    userId: String(appointment.userId),
    userName: appointment.userName || "",
    userEmail: appointment.userEmail || "",
    date: appointment.date,
    time: appointment.time,
    notes: appointment.notes || "",
    status: appointment.status,
    paymentStatus: appointment.paymentStatus || "unpaid",
    createdAt: toIso(appointment.createdAt),
    paidAt: appointment.paidAt ? toIso(appointment.paidAt) : null,
  };
}

export function serializeTransaction(transaction) {
  return {
    id: String(transaction._id),
    appointmentId: String(transaction.appointmentId),
    serviceName: transaction.serviceName || "",
    userId: String(transaction.userId),
    userName: transaction.userName || "",
    userEmail: transaction.userEmail || "",
    amount: Number(transaction.amount || 0),
    currency: transaction.currency || "usd",
    status: transaction.status || "succeeded",
    stripeSessionId: transaction.stripeSessionId || "",
    createdAt: toIso(transaction.createdAt),
  };
}

export function toIso(value) {
  if (!value) return new Date(0).toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? new Date(0).toISOString()
    : parsed.toISOString();
}

export function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

export function todayIso() {
  return startOfToday().toISOString().slice(0, 10);
}
