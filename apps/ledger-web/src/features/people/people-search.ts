import { z } from "zod";

export const peopleSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
});
