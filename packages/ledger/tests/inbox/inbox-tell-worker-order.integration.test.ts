import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { WORK_REQUEST } from "../../src/links/extract/work-request";
import { SLACK_CHANNEL_REPLY } from "../../src/store/visible";
import { asksOf, deriveAsks } from "../asks/ask-support";
import { answerWith, judgeAll, judgeStores } from "../asks/judge-support";
import { slackPost, timestamp } from "../asks/slack-reply-support";
import { linkerServices, linkUp } from "../support/test-linker";
import { rows, withStore, work } from "../support/test-store";
import { derive, pr, stamp } from "../work/work-support";
import { CHARLIE, group, inboxServices, join } from "./inbox-support";

const layer = withStore(
  Layer.mergeAll(inboxServices, linkerServices, judgeStores)
);

it.live(layer)("Tell worker ordering", (test) => {
  for (const late of ["request", "merge"] as const) {
    test.effect(`a late ${late} replays already-scanned follow-ups`, () =>
      Effect.gen(function* () {
        const org = `org_tell_late_${late}`;
        const now = yield* Clock.currentTimeMillis;
        const at = (offset: number) =>
          new Date(now + offset * 1000).toISOString();
        const url = "https://github.com/acme/app/pull/1";
        yield* join(org, CHARLIE);
        yield* stamp(org, pr(1), { state: "open" }, undefined, { at: at(-50) });
        const root = timestamp(now, -40);
        answerWith({ asksAction: 0.95, requestsWork: 0.95 });
        const request = yield* slackPost(org, {
          user: "UMAYA",
          ts: root,
          text: `<@UCHARLIE> can you merge ${url}?`,
        });
        yield* judgeAll(org);
        const [ask] = yield* asksOf(org);
        expect(ask?.last_event_id).toBe(request.id);

        answerWith({ answers: 0.95 });
        yield* slackPost(org, {
          user: "UCHARLIE",
          ts: timestamp(now, -30),
          thread_ts: root,
          text: "I’ll merge it.",
        });
        yield* judgeAll(org);
        const merge = () =>
          stamp(org, pr(1), { state: "merged" }, undefined, { at: at(-20) });
        if (late === "merge") {
          yield* linkUp(org);
        } else {
          yield* merge();
        }
        const note = (offset: number, text: string) =>
          slackPost(org, {
            user: "UCHARLIE",
            ts: timestamp(now, offset),
            text,
          });
        const unrelated = yield* note(-15, "Lunch is in the kitchen.");
        const followUp = yield* note(-10, "Merged and ready to roll out.");
        const replyEdges = () =>
          rows<{ from_ref: string; to_ref: string }>(
            sql`select from_ref, to_ref from ledger.edges
            where org_id = ${org} and basis = ${SLACK_CHANNEL_REPLY} and until_seq is null`
          );
        const cursor = yield* deriveAsks(org);
        const [scanned] = yield* rows<{ seq: string }>(
          sql`select seq::text from ledger.events where org_id = ${org} and id = ${followUp.id}`
        );
        expect(cursor).toBeGreaterThanOrEqual(Number(scanned?.seq));
        expect(yield* replyEdges()).toEqual([]);

        if (late === "merge") {
          yield* merge();
        } else {
          yield* linkUp(org);
        }
        yield* derive(org, 0);
        const [trigger] = yield* rows<{ seq: string }>(
          late === "merge"
            ? sql`select seq::text from ledger.events where org_id = ${org}
              and subject = ${pr(1)} and type = 'github.pull_request.merged'`
            : sql`select seq::text from ledger.edges where org_id = ${org}
              and from_ref = ${request.id} and basis = ${WORK_REQUEST} and until_seq is null`
        );
        expect(Number(trigger?.seq)).toBeGreaterThan(cursor);
        const [tell] = yield* group(org, CHARLIE, "needsYou");
        expect(tell).toMatchObject({ ask: ask?.id, shownAs: "tell" });

        answerWith({ answers: 0.05 });
        expect(yield* deriveAsks(org)).toBe(Number(trigger?.seq) - 1);
        expect(yield* Effect.flatMap(AskJudge, (judge) => judge.runOnce)).toBe(
          1
        );
        expect(yield* replyEdges()).toEqual([]);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([tell]);

        answerWith({ answers: 0.95 });
        yield* judgeAll(org);
        expect(yield* replyEdges()).toEqual([
          { from_ref: followUp.id, to_ref: request.id },
        ]);
        yield* linkUp(org);
        yield* derive(org, 0);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        const [done] = yield* group(org, CHARLIE, "done");
        expect(done?.chain?.id).toBe(tell?.chain?.id);
        const chain = yield* work(org, done?.chain?.id ?? "");
        expect(chain.events.map(({ id }) => id)).toContain(followUp.id);
        expect(chain.events.map(({ id }) => id)).not.toContain(unrelated.id);
      })
    );
  }
});
