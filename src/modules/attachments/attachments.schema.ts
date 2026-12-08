import { z } from "zod";

export const attachmentParamsSchema = z.object({
  protocol: z.string().trim().min(1),
  attachmentId: z.string().uuid(),
});
