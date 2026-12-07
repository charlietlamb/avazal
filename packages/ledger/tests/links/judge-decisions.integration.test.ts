import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, minutesAgo, note } from "../support/notes";
import { scriptedJudge } from "../support/test-judge";
import { linkerWith, linkUp } from "../support/test-linker";
import { assertLinks } from "../support/test-links";
import { append, rows, seedSource, withStore } from "../support/test-store";

const SOURCE = "src_decisions";
const THREAD = "slack:C1:1.000";
const PR = "github:acme/app/pull/7";
const LATE_PR = "github:acme/app/pull/9";
const TICKET = "linear:ENG-42";
const DAY = 24 * 60;

interface Card {
  readonly kind: string;
}

const answers = (
  state: unknown,
  score: (source: Card, candidate: Card) => number,
  several: (source: Card) => number
) => {
  const { source, candidates } = state as {
    source: Card;
    candidates: Record<string, Card>;
  };
  return {
    source_several: several(source),
    ...Object.fromEntries(
      Object.entries(candidates).flatMap(([name, card]) => [
        [name, score(source, card)],
        [`${name}_several`, 0.1],
      ])
    ),
  };
};

const isThread = (card: Card) => card.kind === "thread";

const judge = scriptedJudge((state) =>
  answers(
    state,
    (source, candidate) => {
      if (candidate.kind === "ticket") {
        return 0.2;
      }
      if (source.kind === "ticket") {
        return 0.9;
      }
      return isThread(source) ? 0.7 : 0.8;
    },
    (source) => (isThread(source) ? 0.9 : 0.1)
  )
);

const layer = withStore(
  Layer.mergeAll(EventStoreLive, LinkStoreLive, linkerWith(judge))
);

const post = (
  org: string,
  subject: string,
  minutes: number,
  fields: { replyTo?: string; text: string; title?: string }
) =>
  append(
    org,
    live(SOURCE, [
      note(`${subject}:${minutes}`, {
        subject,
        title: fields.title ?? "Round checkout totals once at the end",
        text: fields.text,
        occurredAt: minutesAgo(minutes),
        logicalId: `${subject}:${minutes}`,
        refs: fields.replyTo ? [{ to: fields.replyTo, rel: "replies_to" }] : [],
      }),
    ])
  );

const reply = (org: string, minutes: number) =>
  post(org, `${THREAD.slice(0, -4)}${minutes}`, minutes, {
    text: "checkout rounding is still a cent off",
    replyTo: THREAD,
  });

const judgedLog = (org: string, to: string) =>
  rows<{ op: string; rel: string }>(sql`
    select l.op, l.rel from ledger.link_log l
    join ledger.events e on e.org_id = l.org_id and e.id = l.from_ref
    where l.org_id = ${org} and e.subject = ${THREAD} and l.to_ref = ${to}
      and l.method like 'judge-%'
    order by l.seq`);

const standing = (org: string, to: string) =>
  rows<{ rel: string }>(sql`
    select g.rel from ledger.edges g
    join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and e.subject = ${THREAD} and g.to_ref = ${to}
      and g.basis like 'judge-%' and g.until_seq is null`);

it.live(layer)("one judged decision per pair", (test) => {
  test.effect(
    "a thread and its pull request judging each other do not relabel the pair back and forth",
    () =>
      Effect.gen(function* () {
        const org = "org_decisions_flip";
        yield* seedSource(org, SOURCE);
        yield* post(org, PR, 60, {
          text: "fixes the off by one cent total in checkout",
        });
        yield* post(org, THREAD, 50, {
          text: "the checkout total is a cent off again for EUR carts",
        });
        yield* linkUp(org);
        yield* reply(org, 40);
        yield* linkUp(org);
        yield* post(org, PR, 30, { text: "rounding moved to the order total" });
        yield* linkUp(org);
        yield* reply(org, 20);
        yield* linkUp(org);
        const log = yield* judgedLog(org, PR);
        expect(log.length).toBeGreaterThan(0);
        expect(log.filter(({ op }) => op === "retract")).toEqual([]);
        expect(new Set(log.map(({ rel }) => rel)).size).toBe(1);
        expect(yield* standing(org, PR)).toHaveLength(1);
      })
  );

  test.effect(
    "a ticket's confident verdict survives the thread re-judging it lower",
    () =>
      Effect.gen(function* () {
        const org = "org_decisions_ticket";
        yield* seedSource(org, SOURCE);
        yield* post(org, TICKET, 60, {
          title: "EUR checkout totals are rounded per line",
          text: "customers see a one cent difference at checkout",
        });
        yield* post(org, THREAD, 50, {
          text: "the checkout total is a cent off again for EUR carts",
        });
        yield* linkUp(org);
        yield* reply(org, 40);
        yield* linkUp(org);
        expect(yield* standing(org, TICKET)).toEqual([{ rel: "discusses" }]);
      })
  );

  test.effect(
    "a message is only judged against work that existed when it was written",
    () =>
      Effect.gen(function* () {
        const org = "org_decisions_late";
        yield* seedSource(org, SOURCE);
        yield* post(org, THREAD, 5 * DAY, {
          text: "the checkout total is a cent off again for EUR carts",
        });
        yield* post(org, PR, 5 * DAY - 20, {
          text: "fixes the off by one cent total in checkout",
        });
        yield* post(org, LATE_PR, 2 * DAY, {
          text: "fixes the off by one cent total in checkout again",
        });
        yield* linkUp(org);
        expect(yield* standing(org, PR)).toHaveLength(1);
        expect(yield* standing(org, LATE_PR)).toEqual([]);
      })
  );

  test.effect(
    "a standing judged link to work created after the message is retracted",
    () =>
      Effect.gen(function* () {
        const org = "org_decisions_stale";
        yield* seedSource(org, SOURCE);
        yield* post(org, THREAD, 5 * DAY, {
          text: "the checkout total is a cent off again for EUR carts",
        });
        yield* post(org, LATE_PR, 2 * DAY, {
          text: "fixes the off by one cent total in checkout again",
        });
        const [first] = yield* rows<{ id: string }>(sql`
          select id from ledger.events where org_id = ${org} and subject = ${THREAD}`);
        const from = first?.id ?? "";
        yield* assertLinks(org, [
          {
            from,
            to: LATE_PR,
            rel: "discusses",
            tier: "auto",
            method: "judge-discusses",
            evidence: [{ eventId: from }],
          },
        ]);
        expect(yield* standing(org, LATE_PR)).toHaveLength(1);
        yield* reply(org, DAY);
        yield* linkUp(org);
        expect(yield* standing(org, LATE_PR)).toEqual([]);
      })
  );
});
