import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeNativeSlackInboxRecovery } from "../../src/chat/native-slack-inbox-recovery";
import { makeInboxHarness } from "./native-slack-inbox-harness";
import { ownershipDelivery } from "./native-slack-inbox-ownership-fixture";

const { allowed, harness } = makeInboxHarness();

it.live(harness, 90_000)("native Slack inbox ownership", (it) => {
  it.effect("keeps the legacy receipt intact and leaves a tombstone after pruning", () =>
    Effect.gen(function* () {
      const delivery = yield* ownershipDelivery("ownership-receipt", allowed);
      const original = yield* delivery.markers;
      expect(original).toHaveLength(1);
      expect(yield* delivery.messages).toEqual([]);
      yield* delivery.runLegacy;
      const imported = yield* delivery.messages;
      expect(imported).toHaveLength(1);
      expect(yield* delivery.markers).toEqual(original);
      expect(yield* delivery.entries).toMatchObject([
        { availableAt: null, payload: null },
      ]);

      yield* delivery.pruneMarkers;
      allowed.add(delivery.organizationId);
      expect((yield* delivery.deliver).status).toBe(200);
      yield* delivery.runLegacy;
      yield* (yield* makeNativeSlackInboxRecovery);
      expect(yield* delivery.messages).toEqual(imported);
      expect(yield* delivery.markers).toEqual([]);
      expect(yield* delivery.runs).toEqual([]);
      expect(yield* delivery.entries).toMatchObject([
        { availableAt: null, payload: null },
      ]);
    })
  );
});
