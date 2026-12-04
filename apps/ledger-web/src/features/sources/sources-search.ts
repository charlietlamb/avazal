import { z } from "zod";

export const sourcesSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z
    .enum(["live", "disconnected", "waiting"])
    .optional()
    .catch(undefined),
  view: z.enum(["list", "grid"]).optional().catch(undefined),
  add: z.boolean().optional().catch(undefined),
});

export type SourcesSearch = z.infer<typeof sourcesSearchSchema>;
