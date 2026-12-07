import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { linkerServices, linkUp } from "../support/test-linker";
import { append, rows, seedSource, withStore } from "../support/test-store";

const SOURCE = "src_dpa_audit";
const CHARLIE = "U0A4D5VEARG";
const AYUSH = "U07NL51UXL6";
const AT = Date.parse("2026-12-07T17:29:20Z");

const linkerLayer = withStore(Layer.merge(EventStoreLive, linkerServices));

const post = (
  org: string,
  seconds: number,
  author: string,
  mentions: readonly string[] = []
) => {
  const ts = `${AT / 1000 + seconds}.000100`;
  const subject = `slack:C0AM2CY6BB8:${ts}`;
  return append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        target: "C0AM2CY6BB8",
        type: "slack.message.posted",
        title: "Message in #team",
        text: "message",
        occurredAt: new Date(AT + seconds * 1000).toISOString(),
        data: { channel: "C0AM2CY6BB8", ts, author, mentions },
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

it.live(linkerLayer)("DPA audit: top-level back-and-forth", (test) => {
  test.effect(
    "the asker's answer to the addressee's reply joins the same conversation",
    () =>
      Effect.gen(function* () {
        const org = "org_dpa_audit";
        yield* seedSource(org, SOURCE);
        const request = yield* post(org, 0, CHARLIE, [AYUSH]);
        yield* linkUp(org);
        const reply = yield* post(org, 34, AYUSH);
        yield* linkUp(org);
        const answer = yield* post(org, 66, CHARLIE);
        yield* linkUp(org);
        expect(yield* repliesOf(org)).toEqual([
          { from_subject: reply, to_ref: request },
          { from_subject: answer, to_ref: request },
        ]);
      })
  );
});
