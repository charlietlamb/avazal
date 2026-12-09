import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { seedGmail } from "./gmail-trigger-fixture";
import { GrantProbes, gmailTriggerLayer } from "./gmail-trigger-harness";

it.live(gmailTriggerLayer)("Gmail trigger settlement probe", (test) => {
  test.effect("denies a queued run if Gmail returns no live grant", () =>
    Effect.gen(function* () {
      const store = yield* TriggerStore;
      const matcher = yield* TriggerMatcher;
      const dispatch = yield* FireDispatch;
      const probes = yield* GrantProbes;
      const mail = yield* seedGmail("gmail-probe-denied");
      const grant = yield* mail.grant;
      const trigger = yield* mail.asOwner(store.get(yield* mail.seedLegacy));
      yield* mail.receive("provider-denied", 101);
      expect(yield* matcher.match(mail.orgId)).toBe(1);

      yield* probes.set(mail.orgId, (boundary) =>
        Effect.sync<undefined>(() => {
          expect(boundary.grantGeneration).toBe(grant);
          expect(boundary.historyId).toBe("101");
          return;
        })
      );
      expect(yield* dispatch.runOnce).toBe(1);
      expect(
        yield* mail.asOwner(store.runs({ triggerId: trigger.id }))
      ).toMatchObject([{ status: "not_sent", reason: "no_longer_matches" }]);
    })
  );

  test.effect(
    "the SQL fence denies a local disconnect after a successful provider check",
    () =>
      Effect.gen(function* () {
        const store = yield* TriggerStore;
        const matcher = yield* TriggerMatcher;
        const dispatch = yield* FireDispatch;
        const probes = yield* GrantProbes;
        const mail = yield* seedGmail("gmail-probe-revoked");
        const grant = yield* mail.grant;
        const trigger = yield* mail.asOwner(store.get(yield* mail.seedLegacy));
        yield* mail.receive("revoked-during-probe", 101);
        expect(yield* matcher.match(mail.orgId)).toBe(1);

        let disconnectedDuringProbe = false;
        yield* probes.set(mail.orgId, (boundary) =>
          Effect.gen(function* () {
            expect(boundary.grantGeneration).toBe(grant);
            yield* mail.startDisconnect;
            disconnectedDuringProbe = true;
            return boundary;
          })
        );
        expect(yield* dispatch.runOnce).toBe(1);
        expect(disconnectedDuringProbe).toBe(true);
        expect(
          yield* mail.asOwner(store.runs({ triggerId: trigger.id }))
        ).toMatchObject([{ status: "not_sent", reason: "no_longer_matches" }]);
      })
  );

  test.effect("rechecks Ledger visibility after a successful grant probe", () =>
    Effect.gen(function* () {
      const store = yield* TriggerStore;
      const matcher = yield* TriggerMatcher;
      const dispatch = yield* FireDispatch;
      const probes = yield* GrantProbes;
      const mail = yield* seedGmail("gmail-probe-visibility");
      const trigger = yield* mail.asOwner(store.get(yield* mail.seedLegacy));
      yield* mail.receive("hidden-during-probe", 101);
      expect(yield* matcher.match(mail.orgId)).toBe(1);

      yield* probes.set(mail.orgId, (boundary) =>
        Effect.gen(function* () {
          expect(yield* Effect.orDie(mail.hideSource)).toBe(true);
          return boundary;
        })
      );
      expect(yield* dispatch.runOnce).toBe(1);
      expect(
        yield* mail.asOwner(store.runs({ triggerId: trigger.id }))
      ).toMatchObject([{ status: "not_sent", reason: "no_longer_matches" }]);
    })
  );
});
