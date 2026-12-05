import { createHash } from "node:crypto";
import type { LinkInput } from "../../../../src/links/link-input";
import { hashRank } from "./github";
import type { Label } from "./label";

const DAY_MS = 86_400_000;
const LAST_SEGMENT = /[^/]+$/u;
const TEXT_LIMIT = 400;
const CONTEXT =
  /^(slack\.message\.|linear\.issue\.created$|github\.pull_request\.(opened|merged|closed)$)/u;
const LABELLED = new Set(["ticket", "chat-id", "chat-free"]);
const PR_OPENED = /^pr-\d+-opened$/u;

type Input = Pick<
  LinkInput,
  "actor" | "data" | "occurredAt" | "subject" | "text" | "title" | "type"
> & { readonly idempotencyKey: string };

const str = (value: unknown) => (typeof value === "string" ? value : undefined);

const view = (input: Input) => {
  const threadTs = str(input.data?.threadTs);
  const channel = str(input.data?.channel);
  return {
    id: input.idempotencyKey,
    at: input.occurredAt,
    subject: input.subject,
    type: input.type,
    author: input.actor?.split(":").at(-1),
    ...(channel ? { channel } : {}),
    ...(threadTs
      ? { replyTo: input.subject.replace(LAST_SEGMENT, threadTs) }
      : {}),
    title: input.title,
    ...(input.text ? { text: input.text.slice(0, TEXT_LIMIT) } : {}),
  };
};

type PacketEvent = ReturnType<typeof view>;

export interface Packet {
  readonly events: readonly PacketEvent[];
  readonly focal: string;
  readonly focalAt: string;
  readonly index: number;
  readonly prev: string;
  readonly stream: number;
}

export interface PacketSet {
  readonly kind: "chat" | "pr";
  readonly sample: number;
  readonly streams: number;
}

export const packetBytes = (packet: Packet) =>
  `${JSON.stringify(packet, null, 1)}\n`;

export const bytesDigest = (bytes: string) =>
  createHash("sha256").update(bytes).digest("hex");

export const blindFocals = (
  inputs: readonly Input[],
  labels: readonly Label[],
  { kind, sample }: Pick<PacketSet, "kind" | "sample">
) => {
  const subjectOf = new Map(
    inputs.map((input) => [input.idempotencyKey, input.subject])
  );
  const discussed = new Set(
    labels
      .filter(({ source }) => source !== "structural")
      .flatMap(({ links }) => links.map(({ to }) => to))
  );
  const inScope = ({ stratum, source, focal, links }: Label) =>
    kind === "chat"
      ? LABELLED.has(stratum) && source !== "structural"
      : PR_OPENED.test(focal) &&
        (discussed.has(subjectOf.get(focal) ?? "") ||
          links.some(({ to }) => to.startsWith("linear:")));
  const inSample = (focal: string) =>
    Number.parseInt(hashRank(`blind:${focal}`).slice(0, 4), 16) / 0x1_00_00 <
    sample;
  return labels
    .filter((label) => inScope(label) && inSample(label.focal))
    .map(({ focal }) => focal);
};

export const asOfStreams = (
  inputs: readonly Input[],
  focalKeys: readonly string[],
  streams: number
): Packet[][] => {
  const context = inputs
    .filter(({ type }) => CONTEXT.test(type))
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const byKey = new Map(inputs.map((input) => [input.idempotencyKey, input]));
  const focals = focalKeys
    .flatMap((key) => byKey.get(key) ?? [])
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const size = Math.ceil(focals.length / streams);
  return Array.from({ length: streams }, (_, stream) => {
    let shownUntil = Number.NEGATIVE_INFINITY;
    let prev = "";
    return focals
      .slice(stream * size, (stream + 1) * size)
      .map((focal, index): Packet => {
        const until = Date.parse(focal.occurredAt);
        const from = Math.max(shownUntil, until - DAY_MS - 1);
        shownUntil = until;
        const packet: Packet = {
          stream,
          index,
          prev,
          focal: focal.idempotencyKey,
          focalAt: focal.occurredAt,
          events: context
            .filter(({ occurredAt }) => {
              const time = Date.parse(occurredAt);
              return time > from && time <= until;
            })
            .map(view),
        };
        prev = bytesDigest(packetBytes(packet));
        return packet;
      });
  });
};

export const packetDigests = (
  inputs: readonly Input[],
  labels: readonly Label[],
  sets: readonly PacketSet[]
) => {
  const digests = new Map<string, Set<string>>();
  for (const set of sets) {
    const packets = asOfStreams(
      inputs,
      blindFocals(inputs, labels, set),
      set.streams
    );
    for (const packet of packets.flat()) {
      const known = digests.get(packet.focal) ?? new Set<string>();
      known.add(bytesDigest(packetBytes(packet)));
      digests.set(packet.focal, known);
    }
  }
  return digests;
};
