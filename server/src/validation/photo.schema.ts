import { z } from "zod";

// Accepts either a real hosted image URL or a client-compressed base64 data
// URI from the upload widget (Phase 6 §8 notes object storage as the proper
// long-term home for uploads; storing a compressed data URI directly in the
// row is the pragmatic interim choice — no cloud storage credentials needed
// to ship this now, swap to signed-upload-URLs later without changing the
// column shape, since both are just strings).
export const photoUrlSchema = z
  .string()
  .max(600_000, "Image is too large — please use a smaller photo")
  .refine(
    (value) => /^https?:\/\//.test(value) || /^data:image\/(png|jpe?g|webp|gif);base64,/.test(value),
    "Must be a valid image URL or an uploaded image",
  )
  .optional();
