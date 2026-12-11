import { z } from "zod";
import { ENGAGEMENT_FILTERS } from "@/lib/analytics";
import { RECIPIENT_STATUSES } from "@/lib/types";

const recipientFilterFields = {
  status: z.enum(RECIPIENT_STATUSES).optional(),
  engagement: z.enum(ENGAGEMENT_FILTERS).optional(),
  q: z.string().max(200).optional(),
};

function exclusiveStatusEngagement<T extends { status?: string; engagement?: string }>(
  v: T,
  ctx: z.RefinementCtx,
) {
  if (v.status && v.engagement) {
    ctx.addIssue({
      code: "custom",
      message: "Use either status or engagement, not both",
      path: ["engagement"],
    });
  }
}

/** Shared list query for campaign recipients. Status and engagement are mutually exclusive. */
export const recipientListQuery = z
  .object({
    ...recipientFilterFields,
    cursor: z.string().max(600).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .superRefine(exclusiveStatusEngagement);

/** Export query (no pagination). */
export const recipientExportQuery = z.object(recipientFilterFields).superRefine(exclusiveStatusEngagement);

export type RecipientListQuery = z.infer<typeof recipientListQuery>;
