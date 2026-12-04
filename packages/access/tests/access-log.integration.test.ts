import { expect } from "bun:test";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { GrantId } from "@avazal/schema/access/ids";
import { AgentId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Layer, Option, TestClock } from "effect";
import { AccessLog, AccessLogLive } from "../src/access-log";
import {
  agentOf,
  guestOf,
  memberOf,
  ORG,
  OTHER_ORG,
  seedMembers,
} from "./principals";

const OWNER = memberOf("usr_log_owner");
const PEER = memberOf("usr_log_peer");
const AGENT = agentOf("usr_log_owner", ["messages:read"]);
const GUEST = guestOf("usr_log_guest");
const GRANT = "grt_log" as GrantId;

const Seeded = Layer.effectDiscard(
  seedMembers([OWNER, PEER, memberOf("usr_log_guest", "member", OTHER_ORG)])
).pipe(Layer.provideMerge(TestDatabase));

const layer = AccessLogLive.pipe(Layer.provideMerge(Seeded));

const actorsOf = (objectId: string) =>
  Effect.flatMap(AccessLog, (log) => log.history(ORG, objectId)).pipe(
    Effect.map((events) =>
      events.map(({ action, actorUserId, actorAgentId, grantId, source }) => ({
        action,
        actorUserId,
        actorAgentId,
        grantId,
        source,
      }))
    )
  );

it.layer(layer)("AccessLog", (test) => {
  test.effect(
    "granting and revoking each write an event naming the actor and grant",
    () =>
      Effect.gen(function* () {
        const log = yield* AccessLog;
        const objectId = "mthr_log_grant";
        yield* log.record({
          action: "granted",
          organizationId: ORG,
          objectId,
          actor: Option.some(OWNER),
          grantId: GRANT,
        });
        yield* TestClock.adjust(Duration.seconds(1));
        yield* log.record({
          action: "revoked",
          organizationId: ORG,
          objectId,
          actor: Option.some(AGENT),
          grantId: GRANT,
        });
        expect(yield* actorsOf(objectId)).toEqual([
          {
            action: "revoked",
            actorUserId: OWNER.userId,
            actorAgentId: AgentId.make("agid_usr_log_owner"),
            grantId: GRANT,
            source: null,
          },
          {
            action: "granted",
            actorUserId: OWNER.userId,
            actorAgentId: null,
            grantId: GRANT,
            source: null,
          },
        ]);
      })
  );

  test.effect("only a viewer's first open is written", () =>
    Effect.gen(function* () {
      const log = yield* AccessLog;
      const objectId = "mthr_log_view";
      const open = (actor: typeof OWNER | typeof GUEST) =>
        log.record({
          action: "viewed",
          organizationId: ORG,
          objectId,
          actor: Option.some(actor),
        });
      yield* open(PEER);
      yield* open(PEER);
      yield* open(GUEST);
      yield* open(GUEST);
      const events = yield* actorsOf(objectId);
      expect(events.map((event) => event.actorUserId).sort()).toEqual(
        [GUEST.userId, PEER.userId].sort()
      );
    })
  );

  test.effect(
    "a signed-out view is written once per Slack team and referral",
    () =>
      Effect.gen(function* () {
        const log = yield* AccessLog;
        const objectId = "F_log_page";
        const open = (source: { teamId?: string; referralCode?: string }) =>
          log.record({
            action: "viewed",
            organizationId: ORG,
            objectId,
            actor: Option.none(),
            source,
          });
        yield* open({ teamId: "T1", referralCode: "ref_a" });
        yield* open({ teamId: "T1", referralCode: "ref_a" });
        yield* open({ teamId: "T1", referralCode: "ref_b" });
        yield* open({ teamId: "T2" });
        const events = yield* actorsOf(objectId);
        expect(events.every((event) => event.actorUserId === null)).toBe(true);
        expect(events.map((event) => event.source)).toEqual(
          expect.arrayContaining([
            { teamId: "T1", referralCode: "ref_a" },
            { teamId: "T1", referralCode: "ref_b" },
            { teamId: "T2" },
          ])
        );
        expect(events).toHaveLength(3);
      })
  );

  test.effect(
    "history is scoped to the object's org, newest first and limited",
    () =>
      Effect.gen(function* () {
        const log = yield* AccessLog;
        const objectId = "cnt_log_history";
        yield* Effect.forEach(
          [ORG, ORG, ORG, OTHER_ORG],
          (organizationId) =>
            log
              .record({
                action: "granted",
                organizationId,
                objectId,
                actor: Option.some(OWNER),
                grantId: GRANT,
              })
              .pipe(Effect.zipLeft(TestClock.adjust(Duration.seconds(1)))),
          { discard: true }
        );
        const all = yield* log.history(ORG, objectId);
        expect(all).toHaveLength(3);
        expect(all.map((event) => event.at.getTime())).toEqual(
          all.map((event) => event.at.getTime()).sort((a, b) => b - a)
        );
        expect(yield* log.history(ORG, objectId, 2)).toEqual(all.slice(0, 2));
      })
  );

  test.effect("pruning drops events older than a year and keeps the rest", () =>
    Effect.gen(function* () {
      const log = yield* AccessLog;
      const record = (objectId: string) =>
        log.record({
          action: "granted",
          organizationId: ORG,
          objectId,
          actor: Option.some(OWNER),
          grantId: GRANT,
        });
      yield* record("cevt_log_old");
      yield* TestClock.adjust(Duration.days(200));
      yield* record("cevt_log_recent");
      yield* TestClock.adjust(Duration.days(200));
      expect(yield* log.prune).toBeGreaterThanOrEqual(1);
      expect(yield* log.history(ORG, "cevt_log_old")).toEqual([]);
      expect(yield* log.history(ORG, "cevt_log_recent")).toHaveLength(1);
    })
  );
});
