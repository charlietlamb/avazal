import { createHash } from "node:crypto";

export const linkTokenHash = (token: string) =>
  createHash("sha256").update(token).digest("base64url");
