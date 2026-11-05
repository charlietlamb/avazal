import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";

const MAX_SKEW_SECONDS = 300;

export interface SignedRequest {
  readonly rawBody: string;
  readonly signature: string | undefined;
  readonly timestamp: string | undefined;
}

export const signBody = (secret: string, timestamp: string, rawBody: string) =>
  `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex")}`;

export const isValidSignature = (
  secret: string,
  request: SignedRequest,
  nowMillis: number
) => {
  const { signature, timestamp } = request;
  if (signature === undefined || timestamp === undefined) {
    return false;
  }
  const seconds = Number(timestamp);
  if (
    !Number.isInteger(seconds) ||
    Math.abs(nowMillis / 1000 - seconds) > MAX_SKEW_SECONDS
  ) {
    return false;
  }
  return constantTimeEqual(
    signBody(secret, timestamp, request.rawBody),
    signature
  );
};
