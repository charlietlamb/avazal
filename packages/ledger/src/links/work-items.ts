import { createHash } from "node:crypto";

export const workId = (orgId: string, anchor: string) =>
  `wrk_${createHash("sha256").update(`${orgId}\n${anchor}`).digest("hex").slice(0, 20)}`;
