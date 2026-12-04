import { createHash, randomBytes } from "node:crypto";
import { getCurrentAuthContext } from "@better-auth/core/context";
import { APIError } from "better-auth/api";
import { Schema } from "effect";

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

const LegacyToken = Schema.String.pipe(Schema.pattern(/^[A-Za-z]{32}$/));
const Nonce = Schema.String.pipe(Schema.pattern(/^[A-Za-z0-9_-]{43}$/));

const isLegacyToken: (value: string) => boolean = Schema.is(LegacyToken);
const isNonce = Schema.is(Nonce);

export const requiredResource = (
  resource: unknown,
  audiences: readonly string[]
) => {
  if (typeof resource !== "string" || !audiences.includes(resource)) {
    throw new APIError("BAD_REQUEST", {
      error: "invalid_target",
      error_description: "One configured MCP resource is required",
    });
  }
  return resource;
};

export const generateAccessToken =
  (audiences: readonly string[]) => async () => {
    const { body } = await getCurrentAuthContext();
    const resource = requiredResource(body?.resource, audiences);
    return `r1.${hashToken(resource)}.${randomBytes(32).toString("base64url")}`;
  };

export const hasAllowedAudience = (
  token: string,
  audiences: readonly string[],
  allowLegacy: boolean
) => {
  if (isLegacyToken(token)) {
    return allowLegacy;
  }
  const [version, audience, nonce, extra] = token.split(".");
  return (
    version === "r1" &&
    nonce !== undefined &&
    isNonce(nonce) &&
    extra === undefined &&
    audiences.some((resource) => hashToken(resource) === audience)
  );
};
