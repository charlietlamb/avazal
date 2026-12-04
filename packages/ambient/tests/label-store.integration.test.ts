import { expect } from "bun:test";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { LabelStore, LabelStoreLive } from "../src/repositories/label-store";
import { label } from "./label-fixture";

const LabelStoreTestLive = LabelStoreLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const CHECKOUT = "checkout is failing for every EU customer since the deploy";
const LUNCH = "anyone up for lunch at the usual place today?";

it.live(LabelStoreTestLive, 30_000)("label store", (it) => {
  it.effect(
    "SR-03: racing jobs for the same text write the label once, and a new text rewrites it",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* seedOrganization("label-race");
        const store = yield* LabelStore;
        const write = (text: string, type: "bug" | "other") =>
          store.insert(
            organizationId,
            label({
              message: {
                source: "chat",
                conversationId: "chcv_race",
                id: "1.0",
              },
              type,
            }),
            null,
            new Date(),
            { text }
          );

        expect(yield* write(CHECKOUT, "bug")).toBe(true);
        expect(yield* write(CHECKOUT, "bug")).toBe(false);
        expect(yield* write(LUNCH, "other")).toBe(true);
        expect(yield* write(LUNCH, "other")).toBe(false);
      })
  );
});
