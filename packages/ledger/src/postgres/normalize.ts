import { createHash, randomUUID } from "node:crypto";
import type { EventInput } from "../event";
import type { AppendOptions } from "../store";
import { blindTerms } from "./tokens";

const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, entry: unknown) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([left], [right]) =>
            left < right ? -1 : Number(left > right)
          )
        )
      : entry
  );

const tooDeep = (value: unknown, depth = 0): boolean =>
  Boolean(
    value &&
      typeof value === "object" &&
      (depth > 32 ||
        Object.values(value).some((entry) => tooDeep(entry, depth + 1)))
  );

const day = 86_400_000;

export const normalize = (
  input: EventInput,
  org: string,
  secret: string,
  now: number,
  bases: NonNullable<AppendOptions["bases"]>[number]
) => {
  const {
    actor,
    data,
    idempotencyKey,
    occurredAt,
    refs = [],
    subject,
    text,
    title,
    type,
    url,
  } = input;
  if (
    tooDeep(data) ||
    (data && Buffer.byteLength(JSON.stringify(data)) > 65_536)
  ) {
    return {
      kind: "rejected" as const,
      reason: "Keep event data below 64 KiB and at most 32 levels deep",
    };
  }
  if (occurredAt && Date.parse(occurredAt) > now + day) {
    return {
      kind: "rejected" as const,
      reason: "Set occurredAt no more than one day in the future",
    };
  }
  const receivedAt = new Date(now).toISOString();
  const body = { title, text, url, data };
  const sortedRefs = [...refs].map(({ to, rel }) => [to, rel]).sort();
  const fingerprint = createHash("sha256")
    .update(
      canonical({ actor, body, occurredAt, refs: sortedRefs, subject, type })
    )
    .digest("hex");
  return {
    kind: "ready" as const,
    row: {
      id: `evt_${BigInt(`0x${randomUUID().replaceAll("-", "")}`)
        .toString(36)
        .padStart(26, "0")}`,
      actor: actor ?? null,
      body,
      dedupe_key: idempotencyKey ?? fingerprint,
      fingerprint,
      occurred_at: occurredAt ?? receivedAt,
      received_at: receivedAt,
      refs: refs.map(({ to, rel }, i) => ({
        target: to,
        rel,
        basis: bases?.[i] ?? "asserted",
      })),
      search_terms: blindTerms(secret, org, `${title} ${text ?? ""}`),
      subject,
      time_source: occurredAt ? "occurred" : "received",
      type,
    },
  };
};
