import { createHash } from "node:crypto";

export const dedupHash = (key: string) =>
  createHash("sha256").update(key).digest("hex");
