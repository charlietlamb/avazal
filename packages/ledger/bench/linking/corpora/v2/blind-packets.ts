import type { LinkInput } from "../../../../src/links/link-input";

const DAY_MS = 86_400_000;
const LAST_SEGMENT = /[^/]+$/u;
const TEXT_LIMIT = 400;
const CONTEXT =
  /^(slack\.message\.|linear\.issue\.created$|github\.pull_request\.(opened|merged|closed)$)/u;

type Input = Pick<
  LinkInput,
  "actor" | "data" | "idempotencyKey" | "occurredAt" | "subject" | "title"
> & { readonly text?: string; readonly type: string };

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

export type PacketEvent = ReturnType<typeof view>;

export interface Packet {
  readonly events: readonly PacketEvent[];
  readonly focal: string;
  readonly focalAt: string;
  readonly index: number;
  readonly stream: number;
}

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
    return focals
      .slice(stream * size, (stream + 1) * size)
      .map((focal, index): Packet => {
        const until = Date.parse(focal.occurredAt);
        const from = Math.max(shownUntil, until - DAY_MS - 1);
        shownUntil = until;
        return {
          stream,
          index,
          focal: focal.idempotencyKey,
          focalAt: focal.occurredAt,
          events: context
            .filter(({ occurredAt }) => {
              const time = Date.parse(occurredAt);
              return time > from && time <= until;
            })
            .map(view),
        };
      });
  });
};
