import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { Router, type ErrorRequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { blockDemo, requireAuth, requireRole } from "../../middleware/auth.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const imagesRouter = Router({ mergeParams: true });

// keep the file in memory: max 1 file of 5 MB, images only
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, done) => {
    done(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype));
  },
});

function sendToCloudinary(buffer: Buffer) {
  return new Promise<UploadApiResponse>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { folder: "homivo", allowed_formats: ["jpg", "png", "webp"] },
        (error, result) => (result ? resolve(result) : reject(error)),
      )
      .end(buffer);
  });
}

imagesRouter.post(
  "/",
  requireAuth,
  requireRole("agent", "admin"),
  blockDemo,
  // check ownership BEFORE accepting the file
  async (req, res, next) => {
    const id = z.uuid().safeParse(req.params.id);
    const found = id.success
      ? await db.query(
          "SELECT 1 FROM properties WHERE id = $1 AND ($2::boolean OR owner_id = $3)",
          [id.data, res.locals.user.role === "admin", res.locals.user.id],
        )
      : null;
    if (!found?.rowCount) {
      res.status(404).json({ error: "Property not found" });
      return;
    }
    const count = await db.query(
      "SELECT count(*)::int AS total FROM property_images WHERE property_id = $1",
      [req.params.id],
    );
    if (count.rows[0].total >= 10) {
      res.status(400).json({ error: "Maximum of 10 photos" });
      return;
    }
    next();
  },
  upload.single("photo"),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "Send a JPG, PNG or WebP as 'photo'" });
      return;
    }
    const uploaded = await sendToCloudinary(req.file.buffer);
    const result = await db.query(
      `INSERT INTO property_images (property_id, url, public_id)
       VALUES ($1, $2, $3) RETURNING id, url`,
      [req.params.id, uploaded.secure_url, uploaded.public_id],
    );
    // new photos from an agent need admin approval again
    if (res.locals.user.role !== "admin") {
      await db.query("UPDATE properties SET status = 'pending' WHERE id = $1", [req.params.id]);
    }
    res.status(201).json({ image: result.rows[0] });
  },
);

const onUploadError: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: "Upload one photo, 5 MB or smaller" });
    return;
  }
  next(err);
};
imagesRouter.use(onUploadError);