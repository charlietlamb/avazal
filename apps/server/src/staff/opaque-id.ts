import { createHmac } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { STAFF_ORIGIN, type StaffConfig } from "./config";

const keyFor = (config: StaffConfig, purpose: string) =>
  createHmac("sha256", config.key).update(purpose).digest();

export const opaqueWorkspaceId = (config: StaffConfig, id: string) =>
  createHmac("sha256", keyFor(config, "workspace-label"))
    .update(id)
    .digest("hex")
    .slice(0, 16);

export const encodeCursor = (config: StaffConfig, id: string, now: Date) =>
  new EncryptJWT({ after: id })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuer(STAFF_ORIGIN)
    .setAudience("staff-workspace-page")
    .setExpirationTime(Math.floor(now.getTime() / 1000) + 900)
    .encrypt(keyFor(config, "workspace-page"));

export const decodeCursor = async (
  config: StaffConfig,
  token: string,
  now: Date
) => {
  if (token.length > 1024) {
    return;
  }
  const result = await jwtDecrypt(token, keyFor(config, "workspace-page"), {
    issuer: STAFF_ORIGIN,
    audience: "staff-workspace-page",
    currentDate: now,
    requiredClaims: ["exp"],
    keyManagementAlgorithms: ["dir"],
    contentEncryptionAlgorithms: ["A256GCM"],
  }).catch(() => undefined);
  const after = result?.payload.after;
  return typeof after === "string" ? after : undefined;
};
