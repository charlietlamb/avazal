import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { AskDeriverLive } from "../../src/asks/store/ask-deriver-live";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { chainAsks } from "../../src/inbox/store/viewer-asks-repository";
import { makeStoreMethods } from "../../src/store/store-methods";
import { counts, group, join } from "../inbox/inbox-support";
import { execute, rows, withStore } from "../support/test-store";
import { deriveAsks } from "./ask-support";
import {
  answerBy,
  jev,
  jobsOf,
  judgeAll,
  judgeStores,
  MAYA,
  say,
} from "./judge-support";

const CHARLIE = "slack:user:T1:UCHARLIE";
const FYI = "slack:C2/1.000";
const REAL = "slack:C2/2.000";

const layer = withStore(Layer.mergeAll(judgeStores, InboxStoreLive));

const deriveJudgeOff = (org: string) =>
  Effect.provide(
    deriveAsks(org),
    AskDeriverLive.pipe(
      Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(new Map())))
    )
  );

const openAsks = (org: string) =>
  rows<{ id: string; root: string }>(
    sql`select id, root from ledger.asks where org_id = ${org} and until_seq is null order by root`
  );

const waitingOf = (org: string, root: string) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { forOrg } = yield* makeStoreMethods("Test");
    return yield* forOrg(
      "chainAsks",
      org
    )(
      chainAsks(
        db,
        { orgId: org, viewer: null, asOfSeq: Number.MAX_SAFE_INTEGER },
        [root],
        10
      ).pipe(Effect.map(({ asks }) => asks))
    );
  }).pipe(Effect.orDie);

const messageOf = (state: unknown) =>
  typeof state === "object" && state !== null && "message" in state
    ? String(state.message)
    : "";

it.live(layer)("judge-off asks when the judge turns on", (test) => {
  test.effect(
    "an FYI mention leaves the Inbox and a real ask keeps its row",
    () =>
      Effect.gen(function* () {
        const org = "org_replay_cleanup";
        yield* join(org, CHARLIE);
        yield* say(org, MAYA, "thanks @charlie", "2026-12-06T09:00:00Z", {
          mentions: ["UCHARLIE"],
          subject: FYI,
        });
        yield* say(
          org,
          MAYA,
          "can you sign off the SOC 2 report?",
          "2026-12-06T09:05:00Z",
          {
            mentions: ["UCHARLIE"],
            subject: REAL,
          }
        );
        yield* deriveJudgeOff(org);
        const before = yield* openAsks(org);
        expect(before.map((row) => row.root)).toEqual([FYI, REAL]);
        expect(yield* counts(org, CHARLIE)).toEqual({
          needsYou: 2,
          waiting: 0,
          hidden: 0,
        });

        answerBy(({ state }) => ({
          asksAction: messageOf(state).includes("can you") ? 0.92 : 0.05,
          requestsWork: 0.2,
        }));
        yield* judgeAll(org);

        const real = before.filter((row) => row.root === REAL);
        expect(yield* openAsks(org)).toEqual(real);
        expect(
          (yield* group(org, CHARLIE, "needsYou")).map((item) =>
            String(item.ask)
          )
        ).toEqual(real.map((row) => row.id));
        for (const stage of ["waiting", "done"] as const) {
          expect(yield* group(org, CHARLIE, stage)).toEqual([]);
        }
        expect(yield* counts(org, CHARLIE)).toEqual({
          needsYou: 1,
          waiting: 0,
          hidden: 0,
        });
        expect(yield* waitingOf(org, FYI)).toEqual([]);
        expect(jev.calls()).toHaveLength(2);

        yield* execute(
          sql`update ledger.ask_cursors set epoch = 1 where org_id = ${org}`
        );
        yield* judgeAll(org);
        expect(jev.calls()).toHaveLength(2);
        expect(yield* openAsks(org)).toEqual(real);
        expect(yield* jobsOf(org)).toEqual([
          { state: "done", reason: null },
          { state: "done", reason: null },
        ]);
      })
  );
});
