import { createPublicKey } from "node:crypto";
import type { HealthItem } from "@avazal/schema/deliverability";
import { Either } from "effect";
import type { DnsAnswer } from "./dns";

const DKIM_SELECTOR = "google";
const MIN_KEY_BITS = 1024;
const PREFERRED_KEY_BITS = 2048;
const TAG_SEPARATOR = /;\s*/;
const WHITESPACE = /\s+/g;
const LONG_KEY = /p=([A-Za-z0-9+/=]{24,})/;

const abbreviateKey = (record: string) =>
  record.replace(
    LONG_KEY,
    (_, key: string) => `p=${key.slice(0, 12)}…${key.slice(-6)}`
  );

export const dkimHost = (domain: string) =>
  `${DKIM_SELECTOR}._domainkey.${domain}`;

const parseTags = (record: string) =>
  new Map(
    record
      .split(TAG_SEPARATOR)
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf("=");
        return at === -1
          ? ([pair.toLowerCase(), ""] as const)
          : ([
              pair.slice(0, at).trim().toLowerCase(),
              pair.slice(at + 1).trim(),
            ] as const);
      })
  );

const keyBits = (base64: string) => {
  try {
    return createPublicKey({
      key: Buffer.from(base64.replace(WHITESPACE, ""), "base64"),
      format: "der",
      type: "spki",
    }).asymmetricKeyDetails?.modulusLength;
  } catch {
    return;
  }
};

const isDkimRecord = (value: string) => {
  const tags = parseTags(value);
  return tags.get("v")?.toUpperCase() === "DKIM1" || tags.has("p");
};

const TITLE = "DKIM";

const placeholder = (domain: string) => ({
  type: "TXT" as const,
  host: dkimHost(domain),
  value: "v=DKIM1; k=rsa; p=<the key from the Admin console>",
});

const generateKey = (domain: string) => ({
  summary:
    "In the Google Admin console, open Apps, Google Workspace, Gmail, Authenticate email. Generate a 2048-bit key, publish it as this TXT record, then click Start authentication.",
  record: placeholder(domain),
});

export const dkimItem = (
  domain: string,
  answer: DnsAnswer | undefined
): HealthItem => {
  const host = dkimHost(domain);
  const base = { id: "dkim" as const, title: TITLE };
  if (answer === undefined || Either.isLeft(answer)) {
    return {
      ...base,
      state: "not_enough_data",
      detail: `Couldn't look up the DKIM key for ${domain}. Try again in a minute.`,
      evidence: "DNS lookup failed",
    };
  }
  const record = answer.right.find(isDkimRecord);
  if (record === undefined) {
    return {
      ...base,
      state: "action",
      detail: `There's no DKIM key at ${host}. Google Workspace signs your mail with its default domain instead, so DMARC can't align with ${domain}.`,
      evidence: `No DKIM record at ${host}`,
      fix: generateKey(domain),
    };
  }
  const tags = parseTags(record);
  const evidence = `${host}\n${abbreviateKey(record)}`;
  const key = tags.get("p") ?? "";
  if (key === "") {
    return {
      ...base,
      state: "action",
      detail: "The DKIM key is empty, which means it was revoked.",
      evidence,
      fix: generateKey(domain),
    };
  }
  const hashes = (tags.get("h") ?? "")
    .split(":")
    .map((hash) => hash.trim().toLowerCase())
    .filter(Boolean);
  if (hashes.length > 0 && hashes.every((hash) => hash === "sha1")) {
    return {
      ...base,
      state: "action",
      detail:
        "The DKIM key only allows rsa-sha1, which receivers no longer accept.",
      evidence,
      fix: generateKey(domain),
    };
  }
  const keyType = (tags.get("k") ?? "rsa").toLowerCase();
  if (keyType !== "rsa") {
    return {
      ...base,
      state: "good",
      detail: `${domain} publishes a ${keyType} DKIM key for Google Workspace.`,
      evidence,
    };
  }
  const bits = keyBits(key);
  if (bits === undefined) {
    return {
      ...base,
      state: "action",
      detail:
        "The DKIM key can't be read, so receivers can't verify your signature.",
      evidence,
      fix: generateKey(domain),
    };
  }
  if (bits < MIN_KEY_BITS) {
    return {
      ...base,
      state: "action",
      detail: `The DKIM key is ${bits} bits. Receivers need at least ${MIN_KEY_BITS}.`,
      evidence,
      fix: generateKey(domain),
    };
  }
  if (bits < PREFERRED_KEY_BITS) {
    return {
      ...base,
      state: "watch",
      detail: `The DKIM key is ${bits} bits. It works, and ${PREFERRED_KEY_BITS} bits is preferred.`,
      evidence,
      fix: generateKey(domain),
    };
  }
  return {
    ...base,
    state: "good",
    detail: `Google Workspace signs mail for ${domain} with a ${bits}-bit key.`,
    evidence,
  };
};
