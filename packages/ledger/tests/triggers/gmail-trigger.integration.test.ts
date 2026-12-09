import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { GMAIL_RESULT } from "../../src/schema/trigger";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { seedGmail } from "./gmail-trigger-fixture";
import { gmailTriggerLayer } from "./gmail-trigger-harness";

it.live(gmailTriggerLayer)("Gmail triggers in Avazal", (test) => {
  test.effect(
    "creates privately, records one generic run for duplicate delivery, and rearms on edit and re-enable",
    () =>
      Effect.gen(function* () {
        const store = yield* TriggerStore;
        const matcher = yield* TriggerMatcher;
        const dispatch = yield* FireDispatch;
        const mail = yield* seedGmail("gmail-lifecycle");
        const match = matcher.match(mail.orgId);

        yield* mail.receive("pre-arm", 101);
        expect(
          yield* mail
            .asPeer(
              store.create({
                ...mail.draft(),
                prompt: "Send me a note",
                routes: [{ _tag: "Me" }],
              })
            )
            .pipe(Effect.flip)
        ).toMatchObject({ _tag: "TriggerUnsupported" });
        const created = yield* mail.asOwner(store.get(yield* mail.seedLegacy));
        expect(created).toMatchObject({ enabled: true, name: "Gmail arrives" });

        yield* mail.publish("without-receipt");
        yield* mail.receive("late-import-at-arm-floor", 101);
        yield* mail.receive("replayed-with-valid-receipt", 102, {
          mode: "replay",
        });
        expect(yield* match).toBe(0);
        yield* mail.receive("stale-internal-date", 103, {
          internalDate: new Date(0),
        });
        expect(yield* match).toBe(0);
        yield* mail.receive("first", 104);
        expect(yield* match).toBe(1);
        yield* mail.publish("first");
        expect(yield* match).toBe(0);
        expect(yield* dispatch.runOnce).toBe(1);
        expect(yield* dispatch.runOnce).toBe(0);

        const runs = mail.asOwner(store.runs({ triggerId: created.id }));
        const [run, ...others] = yield* runs;
        expect(others).toEqual([]);
        expect(run).toMatchObject({
          chain: null,
          destination: { _tag: "InAvazal" },
          eventLabel: GMAIL_RESULT,
          reason: null,
          status: "sent",
          triggerId: created.id,
        });
        expect(run).not.toHaveProperty("sourceUrl");
        if (run === undefined) {
          return yield* Effect.dieMessage("Expected a settled Gmail run");
        }

        expect(yield* mail.asPeer(store.list)).toEqual([]);
        expect(yield* mail.asOwner(store.get(created.id))).toMatchObject({
          id: created.id,
        });
        expect(
          yield* mail.asPeer(store.get(created.id)).pipe(Effect.flip)
        ).toMatchObject({ _tag: "TriggerNotFound" });
        expect(yield* mail.asPeer(store.runs({}))).toEqual([]);
        expect(
          yield* mail.asPeer(store.runs({ triggerId: created.id }))
        ).toEqual([]);
        expect(
          yield* mail.asPeer(store.retry(run.id)).pipe(Effect.flip)
        ).toMatchObject({
          _tag: "RunNotFound",
        });

        yield* mail.receive("before-edit", 105);
        expect(
          yield* mail.asOwner(
            store.update({ id: created.id, draft: mail.draft("Renamed") })
          )
        ).toMatchObject({ enabled: true, name: "Renamed" });
        expect(yield* match).toBe(0);
        yield* mail.receive("after-edit", 106);
        expect(yield* match).toBe(1);
        expect(yield* dispatch.runOnce).toBe(1);

        expect(
          yield* mail.asOwner(store.update({ id: created.id, enabled: false }))
        ).toMatchObject({ enabled: false });
        yield* mail.receive("while-disabled", 107);
        expect(yield* match).toBe(0);
        expect(
          yield* mail.asOwner(store.update({ id: created.id, enabled: true }))
        ).toMatchObject({ enabled: true });
        yield* mail.publish("while-disabled");
        expect(yield* match).toBe(0);
        yield* mail.receive("after-reenable", 108);
        expect(yield* match).toBe(1);
        expect(yield* dispatch.runOnce).toBe(1);
        expect((yield* runs).map(({ status }) => status)).toEqual([
          "sent",
          "sent",
          "sent",
        ]);
      })
  );

  test.effect(
    "a relink fences a queued run and old-grant receipts cannot match a rearmed trigger",
    () =>
      Effect.gen(function* () {
        const store = yield* TriggerStore;
        const matcher = yield* TriggerMatcher;
        const dispatch = yield* FireDispatch;
        const mail = yield* seedGmail("gmail-relink");
        const match = matcher.match(mail.orgId);
        const originalGrant = yield* mail.grant;
        const trigger = yield* mail.asOwner(store.get(yield* mail.seedLegacy));

        yield* mail.receive("queued-before-relink", 101);
        expect(yield* match).toBe(1);
        yield* mail.relink;
        expect(yield* mail.grant).not.toBe(originalGrant);
        expect(yield* dispatch.runOnce).toBe(1);
        const runs = mail.asOwner(store.runs({ triggerId: trigger.id }));
        const [denied, ...others] = yield* runs;
        expect(others).toEqual([]);
        expect(denied).toMatchObject({
          destination: { _tag: "InAvazal" },
          status: "not_sent",
          reason: "no_longer_matches",
        });
        if (denied === undefined) {
          return yield* Effect.dieMessage("Expected a denied Gmail run");
        }
        expect(
          yield* mail.asOwner(store.retry(denied.id)).pipe(Effect.flip)
        ).toMatchObject({
          _tag: "RunNotRetryable",
        });
        expect(
          yield* mail.asPeer(store.retry(denied.id)).pipe(Effect.flip)
        ).toMatchObject({
          _tag: "RunNotFound",
        });

        yield* mail.asOwner(store.update({ id: trigger.id, enabled: false }));
        yield* mail.asOwner(store.update({ id: trigger.id, enabled: true }));
        yield* mail.receive("old-grant", 102, { generation: originalGrant });
        expect(yield* match).toBe(0);
        yield* mail.receive("new-grant", 103);
        expect(yield* match).toBe(1);
        expect(yield* dispatch.runOnce).toBe(1);
        expect((yield* runs).map(({ status }) => status).toSorted()).toEqual([
          "not_sent",
          "sent",
        ]);
      })
  );
});
