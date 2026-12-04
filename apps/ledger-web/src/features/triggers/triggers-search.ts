import { z } from "zod";

export const triggersSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["on", "failing", "paused"]).optional().catch(undefined),
  source: z.string().optional().catch(undefined),
});

export type TriggersSearch = z.infer<typeof triggersSearchSchema>;
