import { z } from "zod";
import { MediaStatus, MediaType } from "../../generated/prisma/enums.ts";

export const mediaTypeSchema = z.enum(MediaType);
export const mediaStatusSchema = z.enum(MediaStatus);

const titleSchema = z.string().trim().min(1).max(100);

export const ratingSchema = z.number().int().min(1).max(5);

export const createMediaSchema = z.strictObject({
  title: titleSchema,
  type: mediaTypeSchema,
  status: mediaStatusSchema.default("planned"),
  rating: ratingSchema.optional(),
});

export const updateMediaSchema = z
  .strictObject({
    title: titleSchema.optional(),
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    rating: ratingSchema.optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    error: "At least one field is required",
    // Skip when the body already has other errors, such as unknown fields.
    when: (payload) => payload.issues.length === 0,
  });

const sortOrderSchema = z.enum(["asc", "desc"]);

export const listMediaQuerySchema = z
  .object({
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.literal("rating").optional(),
    order: sortOrderSchema.optional(),
  })
  .refine((query) => query.order === undefined || query.sort === "rating", {
    error: "Requires sort=rating",
    path: ["order"],
    // Run even when other parameters are invalid, so that an invalid `sort`
    // and this error are reported together. Skip when `order` itself is
    // invalid: its own error is enough.
    when: (payload) =>
      z.object({ order: sortOrderSchema }).safeParse(payload.value).success,
  });

export const mediaIdParamsSchema = z.object({
  id: z.coerce.number().int().min(1).max(2147483647),
});

export type MediaTypeValue = z.infer<typeof mediaTypeSchema>;
export type MediaStatusValue = z.infer<typeof mediaStatusSchema>;
export type CreateMediaInput = z.infer<typeof createMediaSchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type MediaIdParams = z.infer<typeof mediaIdParamsSchema>;
