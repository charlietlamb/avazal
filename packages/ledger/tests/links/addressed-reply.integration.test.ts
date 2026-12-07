import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { linkerServices, linkUp } from "../support/test-linker";
import { append, rows, seedSource, withStore } from "../support/test-store";

const SOURCE = "src_addressed";
const ASKER = "U0ASKER";
const ADDRESSEE = "U0ADDRESSEE";
const AT = Date.parse("2026-12-01T12:31:00Z");

const linkerLayer = withStore(Layer.merge(EventStoreLive, linkerServices));

const post = (
  org: string,
  channel: string,
  seconds: number,
  author: string,
  mentions: readonly string[] = []
) => {
  const ts = `${AT / 1000 + seconds}.000100`;
  const subject = `slack:${channel}:${ts}`;
  return append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        target: channel,
        type: "slack.message.posted",
        title: "Message in #team",
        text: "message",
        occurredAt: new Date(AT + seconds * 1000).toISOString(),
        data: { channel, ts, author, mentions },
      }),
    ])
  ).pipe(Effect.as(subject));
};

const repliesOf = (org: string) =>
  rows<{ from_subject: string; to_ref: string }>(sql`
    select e.subject as from_subject, g.to_ref
    from ledger.edges g
    join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and g.rel = 'replies_to' and g.tier = 'extracted'
      and g.until_seq is null
    order by e.subject`);

it.live(linkerLayer)("addressed replies", (test) => {
  test.effect(
    "the addressee's quick top-level reply joins the request's conversation",
    () =>
      Effect.gen(function* () {
        const org = "org_addressed_reply";
        yield* seedSource(org, SOURCE);
        const request = yield* post(org, "C1", 0, ASKER, [ADDRESSEE]);
        yield* linkUp(org);
        const reply = yield* post(org, "C1", 18, ADDRESSEE);
        yield* linkUp(org);
        expect(yield* repliesOf(org)).toEqual([
          { from_subject: reply, to_ref: request },
        ]);
      })
  );

  test.effect(
    "a later message, another channel or another person stays apart",
    () =>
      Effect.gen(function* () {
        const org = "org_addressed_apart";
        yield* seedSource(org, SOURCE);
        yield* post(org, "C1", 0, ASKER, [ADDRESSEE]);
        yield* post(org, "C2", 10, ADDRESSEE);
        yield* post(org, "C1", 20, ASKER);
        yield* post(org, "C1", 900, ADDRESSEE);
        yield* linkUp(org);
        expect(yield* repliesOf(org)).toEqual([]);
      })
  );
});
