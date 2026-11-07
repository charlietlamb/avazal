import { createHash } from "node:crypto";

export const idempotencyDigest = (
  org: string,
  id: string,
  actorId: string,
  key: string
) =>
  createHash("sha256")
    .update(JSON.stringify([org, id, actorId, key]))
    .digest("hex");
