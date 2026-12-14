import { Router } from "express";
import { z } from "zod";
import { env, isImgbbConfigured } from "../config/env.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError, asyncHandler } from "../utils/http.js";

const router = Router();

const uploadSchema = z.object({
  image: z
    .string()
    .min(1, "Choose an image to upload.")
    .max(8_000_000, "That image is too large. Please use one under 5 MB."),
  name: z.string().trim().max(120).optional().default("salonbook-image"),
});

const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

router.post(
  "/",
  authenticate,
  requireAdmin,
  validate(uploadSchema),
  asyncHandler(async (req, res) => {
    if (!isImgbbConfigured) {
      throw new ApiError(
        503,
        "Image uploads are not configured. Add IMGBB_API_KEY or paste an image URL instead.",
      );
    }

    const match = req.body.image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);

    if (!match || !allowedTypes.includes(match[1].toLowerCase())) {
      throw new ApiError(
        422,
        "Please upload a JPEG, PNG, WebP, or GIF image.",
      );
    }

    const base64 = match[2];

    if (Buffer.byteLength(base64, "base64") > 6 * 1024 * 1024) {
      throw new ApiError(422, "Please choose an image smaller than 5 MB.");
    }

    const payload = new URLSearchParams({
      image: base64,
      name: req.body.name || "salonbook-image",
    });

    let response;
    try {
      response = await fetch(
        `https://api.imgbb.com/1/upload?key=${encodeURIComponent(env.imgbbApiKey)}`,
        { method: "POST", body: payload },
      );
    } catch {
      throw new ApiError(
        502,
        "We could not reach ImgBB. Please try again or paste an image URL.",
      );
    }

    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.data?.url) {
      throw new ApiError(
        502,
        data?.error?.message ||
          "ImgBB rejected that upload. Please try another image.",
      );
    }

    res.status(201).json({
      url: data.data.url,
      deleteUrl: data.data.delete_url,
    });
  }),
);

export default router;
