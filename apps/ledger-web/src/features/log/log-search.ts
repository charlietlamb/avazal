import { z } from "zod";

const SOURCE_KINDS = [
  "slack",
  "github",
  "linear",
  "vercel",
  "capy",
  "webhook",
  "sentry",
  "notion",
  "stripe",
  "intercom",
  "pagerduty",
  "zendesk",
] as const;

export const logSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  sources: z.array(z.enum(SOURCE_KINDS)).optional().catch(undefined),
  people: z.array(z.string()).optional().catch(undefined),
  range: z.enum(["today", "week", "month"]).optional().catch(undefined),
  open: z.string().optional().catch(undefined),
});

export type LogSearch = z.infer<typeof logSearchSchema>;
