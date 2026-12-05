import { existsSync, readdirSync, readFileSync } from "node:fs";
import { Schema } from "effect";
import {
  type FixtureEvent,
  fixtureEvent,
} from "../../../fixtures/fixture-event";
import { org, prSubject, slackMessage, slackTs } from "../avazal/events";
import { slug } from "../synthetic/providers";
import { idBearing, trailId } from "./github";
import { heldDir } from "./held";
import type { GoldEdge, Label } from "./label";
import type { V2Split } from "./spec";

const Target = Schema.Union(
  Schema.Struct({
    pr: Schema.Number,
    rel: Schema.Literal("discusses", "touches", "refs"),
  }),
  Schema.Struct({
    ticket: Schema.String,
    rel: Schema.Literal("discusses", "touches", "refs"),
  })
);

const Intent = Schema.Struct({
  verdict: Schema.Literal("link", "none", "ask"),
  targets: Schema.Array(Target),
  why: Schema.String,
});

const Ticket = Schema.Struct({
  id: Schema.String,
  key: Schema.optional(Schema.String),
  at: Schema.String,
  author: Schema.String,
  title: Schema.String,
  description: Schema.String,
  implementedBy: Schema.Array(Schema.Number),
  about: Schema.Array(
    Schema.Struct({ pr: Schema.Number, rel: Schema.Literal("refs") })
  ),
  intent: Intent,
});
type Ticket = typeof Ticket.Type;

const CHANNELS = {
  eng: { id: "CENG", name: "eng" },
  bugs: { id: "CBUG", name: "bugs" },
  product: { id: "CPRD", name: "product" },
  general: { id: "CGEN", name: "general" },
} as const;

const Message = Schema.Struct({
  id: Schema.String,
  at: Schema.String,
  author: Schema.String,
  channel: Schema.Literal("eng", "bugs", "product", "general"),
  thread: Schema.optional(Schema.String),
  text: Schema.String,
  intent: Intent,
});

const Batch = Schema.Struct({
  batch: Schema.String,
  tickets: Schema.Array(Ticket),
  messages: Schema.Array(Message),
});
type Batch = typeof Batch.Type;

const KEY_BASE: Readonly<Record<V2Split, number>> = {
  dev: 100,
  test: 400,
  confirm: 700,
};
const SEQUENCE_STRIDE = 1000;
const placeholder = /\{(T\d+)\}/gu;

export const batchesDir = (split: V2Split) =>
  split === "dev"
    ? new URL("generated/dev/", import.meta.url)
    : heldDir(split);

const decodeBatch = Schema.decodeUnknownSync(Schema.parseJson(Batch));

const loadBatches = (split: V2Split): readonly Batch[] => {
  const dir = batchesDir(split);
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.startsWith("batch-") && name.endsWith(".json"))
        .sort()
        .map((name) => decodeBatch(readFileSync(new URL(name, dir), "utf8")))
    : [];
};

const ticketSubject = (key: string) => `linear:${key}`;
export const ticketFocal = (subject: string) =>
  `linear-${subject.slice("linear:".length)}-created`;
export const ticketTrail = (subject: string) =>
  `v2-ticket-${subject.slice("linear:".length)}`;

const ticketEvent = (
  ticket: Ticket,
  key: string,
  render: (text: string) => string
) =>
  org(
    fixtureEvent(
      0,
      "generic",
      ticketFocal(ticketSubject(key)),
      Date.parse(ticket.at),
      {
        type: "linear.issue.created",
        subject: ticketSubject(key),
        actor: `linear:user:${ticket.author}`,
        title: ticket.title,
        text: render(ticket.description),
        url: `https://linear.app/avazal/issue/${key}/${slug(ticket.title)}`,
        data: {
          identifier: key,
          title: ticket.title,
          team: key.split("-")[0],
          state: "Todo",
        },
      }
    )
  );

export interface GeneratedSplit {
  readonly events: readonly FixtureEvent[];
  readonly implementedBy: ReadonlyMap<number, readonly string[]>;
  readonly labels: readonly Label[];
  readonly tickets: ReadonlyMap<
    string,
    { readonly at: number; readonly trail: number | undefined }
  >;
}

export const generatedSplit = (
  split: V2Split,
  openedAt: ReadonlyMap<number, number>
): GeneratedSplit => {
  const events: FixtureEvent[] = [];
  const labels: Label[] = [];
  const implementedBy = new Map<number, string[]>();
  const tickets = new Map<string, { at: number; trail: number | undefined }>();
  let next = KEY_BASE[split];
  loadBatches(split).forEach((batch, batchIndex) => {
    const keys = new Map<string, string>();
    for (const ticket of batch.tickets) {
      if (!ticket.key) {
        next += 1;
      }
      keys.set(ticket.id, ticket.key ?? `AVZ-${next}`);
    }
    const render = (text: string) =>
      text.replace(placeholder, (whole, id: string) => keys.get(id) ?? whole);
    const subjectOf = (target: typeof Target.Type) =>
      "pr" in target
        ? prSubject(target.pr)
        : ticketSubject(keys.get(target.ticket) ?? target.ticket);
    const visibleAt = (subject: string) => {
      if (subject.startsWith("linear:")) {
        return tickets.get(subject)?.at;
      }
      return openedAt.get(Number(subject.split("/").at(-1)));
    };
    const label = (
      focal: string,
      time: number,
      text: string,
      intent: typeof Intent.Type,
      ticket: boolean,
      cluster: string
    ) => {
      const links: GoldEdge[] = intent.targets.map((target) => ({
        to: subjectOf(target),
        rel: target.rel,
      }));
      const unseen = links.filter(
        ({ to }) => !((visibleAt(to) ?? time) < time)
      );
      const chat = idBearing(text) ? "chat-id" : "chat-free";
      labels.push({
        focal,
        stratum: ticket ? "ticket" : chat,
        cluster,
        verdict: intent.verdict,
        links: intent.verdict === "link" ? links : [],
        source: "generator",
        confidence: intent.verdict === "ask" ? 0.5 : 0.8,
        status: unseen.length > 0 ? "disputed" : "gold",
        note:
          unseen.length > 0
            ? `target not visible as of the event: ${unseen.map(({ to }) => to).join(", ")}`
            : intent.why,
      });
    };
    for (const ticket of batch.tickets.toSorted((a, b) =>
      a.at.localeCompare(b.at)
    )) {
      const key = keys.get(ticket.id) ?? ticket.id;
      const subject = ticketSubject(key);
      const time = Date.parse(ticket.at);
      const trail = ticket.implementedBy[0];
      const event = ticketEvent(ticket, key, render);
      events.push(event);
      label(
        event.input.idempotencyKey,
        time,
        `${ticket.title}\n${render(ticket.description)}`,
        ticket.intent,
        true,
        trail === undefined ? ticketTrail(subject) : trailId(trail)
      );
      tickets.set(subject, { at: time, trail });
      for (const pr of ticket.implementedBy) {
        implementedBy.set(pr, [...(implementedBy.get(pr) ?? []), subject]);
      }
    }
    const roots = new Map<string, string>();
    batch.messages.forEach((message, index) => {
      const time = Date.parse(message.at);
      const ts = slackTs(message.at, batchIndex * SEQUENCE_STRIDE + index + 1);
      const rootTs = message.thread ? roots.get(message.thread) : undefined;
      roots.set(message.id, rootTs ?? ts);
      const text = render(message.text);
      const event = slackMessage(
        rootTs ? "replied" : "posted",
        message.author,
        ts,
        time,
        text,
        rootTs,
        CHANNELS[message.channel]
      );
      events.push(event);
      label(
        event.input.idempotencyKey,
        time,
        text,
        message.intent,
        false,
        `${batch.batch}:${rootTs ?? ts}`
      );
    });
  });
  return { events, labels, implementedBy, tickets };
};
