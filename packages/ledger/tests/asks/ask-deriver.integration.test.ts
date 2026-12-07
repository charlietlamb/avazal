import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { identify } from "../support/test-links";
import { execute, rows } from "../support/test-store";
import { askLayer, asksOf, deriveAsks, eventIdOf, post } from "./ask-support";

const PR = "github:acme/app/pull/1192";
const ADA = "github:user:ada";
const GRACE = "github:user:grace";
const REQUESTED = "github.pull_request.review_requested";
const POSTED = "slack.message.posted";

const request = (org: string, actor: string, reviewer: string, at: string) =>
  post(org, {
    type: REQUESTED,
    subject: PR,
    actor,
    at,
    data: { requestedReviewer: reviewer },
  });

it.live(askLayer)("ask deriver", (test) => {
  test.effect("a review request makes one open decide ask", () =>
    Effect.gen(function* () {
      const org = "org_asks_request";
      yield* request(org, ADA, GRACE, "2026-12-06T10:00:00Z");
      yield* deriveAsks(org);
      const [event] = yield* eventIdOf(org, PR, REQUESTED);
      expect(yield* asksOf(org)).toEqual([
        expect.objectContaining({
          root: PR,
          addressee: GRACE,
          asker: ADA,
          kind: "decide",
          first_event_id: event,
          last_event_id: event,
          open: true,
        }),
      ]);
    })
  );

  test.effect("a second request in the thread bumps the ask", () =>
    Effect.gen(function* () {
      const org = "org_asks_bump";
      yield* request(org, ADA, GRACE, "2026-12-06T10:00:00Z");
      yield* deriveAsks(org);
      yield* request(org, ADA, GRACE, "2026-12-06T12:00:00Z");
      yield* deriveAsks(org);
      const [first, second] = yield* eventIdOf(org, PR, REQUESTED);
      const found = yield* asksOf(org);
      expect(found.map((row) => [row.open, row.last_event_id])).toEqual([
        [false, first],
        [true, second],
      ]);
      expect(new Set(found.map((row) => row.id)).size).toBe(1);
      expect(found[1]?.first_event_id).toBe(first);
    })
  );

  test.effect("a replay from scratch rebuilds the same asks", () =>
    Effect.gen(function* () {
      const org = "org_asks_replay";
      yield* request(org, ADA, GRACE, "2026-12-06T10:00:00Z");
      yield* request(org, ADA, "github:user:bo", "2026-12-06T11:00:00Z");
      yield* deriveAsks(org);
      const before = yield* asksOf(org);
      yield* execute(sql`delete from ledger.asks where org_id = ${org}`);
      yield* execute(sql`delete from ledger.ask_cursors where org_id = ${org}`);
      yield* deriveAsks(org);
      expect(yield* asksOf(org)).toEqual(before);
      expect(before).toHaveLength(2);
    })
  );

  test.effect("a rebuild prunes marks on asks it no longer derives", () =>
    Effect.gen(function* () {
      const org = "org_asks_prune_marks";
      yield* request(org, ADA, GRACE, "2026-12-06T10:00:00Z");
      yield* deriveAsks(org);
      const [kept] = yield* asksOf(org);
      yield* execute(sql`insert into ledger.inbox_marks (org_id, person_id, ask_id, done_seq, updated_at)
        values (${org}, 'per_grace', ${kept?.id}, 1, now()), (${org}, 'per_grace', 'ask_gone', 1, now())`);
      yield* execute(
        sql`update ledger.ask_cursors set epoch = 0 where org_id = ${org}`
      );
      yield* deriveAsks(org);
      const marks = yield* rows<{ ask_id: string }>(
        sql`select ask_id from ledger.inbox_marks where org_id = ${org}`
      );
      expect(marks.map((mark) => mark.ask_id)).toEqual([kept?.id]);
    })
  );

  test.effect("a self-request and a bot's request make no ask", () =>
    Effect.gen(function* () {
      const org = "org_asks_self";
      yield* request(org, GRACE, GRACE, "2026-12-06T10:00:00Z");
      yield* request(org, "github:bot:renovate", GRACE, "2026-12-06T11:00:00Z");
      yield* deriveAsks(org);
      expect(yield* asksOf(org)).toEqual([]);
    })
  );

  test.effect("an identity confirmed later shows the ask to that person", () =>
    Effect.gen(function* () {
      const org = "org_asks_identity";
      yield* request(org, ADA, GRACE, "2026-12-06T10:00:00Z");
      yield* deriveAsks(org);
      yield* identify(org, [
        {
          op: "assert",
          method: "email",
          actor: GRACE,
          personId: "per_grace",
          tier: "verified",
          confidence: 1,
        },
      ]);
      const shown = yield* rows<{ person_id: string }>(
        sql`select i.person_id from ledger.asks a
          join ledger.identities i on i.org_id = a.org_id and i.actor = a.addressee and i.applied and i.until_seq is null
          where a.org_id = ${org} and a.until_seq is null`
      );
      expect(shown).toEqual([{ person_id: "per_grace" }]);
    })
  );

  test.effect(
    "a mention asks with the judge off, a thread reply does not, and an edit never re-asks",
    () =>
      Effect.gen(function* () {
        const org = "org_asks_slack";
        const root = "slack:C1/1.000";
        const mention = (mentions: string[]) =>
          post(org, {
            type: POSTED,
            subject: root,
            actor: "slack:user:T1:UMAYA",
            at: "2026-12-06T10:00:00Z",
            key: "msg-1",
            data: { teamId: "T1", mentions },
          });
        yield* mention(["UDAN"]);
        yield* post(org, {
          type: POSTED,
          subject: "slack:C1/2.000",
          actor: "slack:user:T1:UDAN",
          at: "2026-12-06T10:05:00Z",
          replyTo: root,
          data: { teamId: "T1" },
        });
        yield* deriveAsks(org);
        yield* mention(["UDAN", "UINES"]);
        yield* deriveAsks(org);
        const found = yield* asksOf(org);
        expect(found.map((row) => [row.addressee, row.kind, row.open])).toEqual(
          [["slack:user:T1:UDAN", "reply", true]]
        );
      })
  );
});
