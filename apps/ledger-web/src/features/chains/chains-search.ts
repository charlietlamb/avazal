import { z } from "zod";

export const CHAIN_STATES = [
  "todo",
  "in_progress",
  "in_review",
  "deploy_failed",
  "shipped",
] as const;

export const chainsSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  state: z.enum(CHAIN_STATES).optional().catch(undefined),
  person: z.string().optional().catch(undefined),
  range: z.enum(["today", "week", "month"]).optional().catch(undefined),
});

export type ChainsSearch = z.infer<typeof chainsSearchSchema>;
