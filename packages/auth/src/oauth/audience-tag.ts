import { createHash } from "node:crypto";
import { Option } from "effect";

const SEPARATOR = ".";
const DIGEST_LENGTH = 22;

export const audienceDigest = (resource: string) =>
  createHash("sha256")
    .update(resource)
    .digest("base64url")
    .slice(0, DIGEST_LENGTH);

export const tagAudience = (token: string, resource: string) =>
  `${token}${SEPARATOR}${audienceDigest(resource)}`;

export const audienceTagOf = (token: string) => {
  const at = token.lastIndexOf(SEPARATOR);
  return at === -1 ? Option.none<string>() : Option.some(token.slice(at + 1));
};
