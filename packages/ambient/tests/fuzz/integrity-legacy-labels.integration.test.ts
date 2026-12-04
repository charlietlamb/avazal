import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { LabelStore, LabelStoreLive } from "../../src/repositories/label-store";
import { label } from "../label-fixture";

const LegacyLabelsLive = LabelStoreLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const TEXT = "checkout is failing for every EU customer since the deploy";
const EDITED = "checkout is failing for every US customer since the deploy";

const legacyRow = (organizationId: string, ref: MessageRef) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute(
        sql`insert into ambient_labels
          (message_source, conversation_id, message_id, organization_id, type, type_p, source, policy_version, created_at)
          values (${ref.source}, ${ref.conversationId}, ${ref.id}, ${organizationId}, 'bug', 0.9, 'jev', 1, now())`
      )
    )
  );

it.live(LegacyLabelsLive, 60_000)(
  "labels written before answers and text_hmac",
  (it) => {
    it.effect(
      "LG-07: a label row with no answers and no text hash reads back whole, in every read the store has",
      () =>
        Effect.gen(function* () {
          const { organizationId } = yield* seedOrganization("legacy-labels");
          const store = yield* LabelStore;
          const ref: MessageRef = {
            source: "chat",
            conversationId: "chcv_legacy",
            id: "1.0",
          };
          yield* legacyRow(organizationId, ref);

          const [found] = yield* store.of(organizationId, [ref]);
          expect(found).toMatchObject({
            message: ref,
            type: "bug",
            typeP: 0.9,
            source: "jev",
            policyVersion: 1,
            threadId: null,
            matched: [],
          });
          expect(found?.incidentP).toBeUndefined();
          expect(found?.asksActionP).toBeUndefined();
          expect(found?.model).toBeUndefined();

          const recent = yield* store.since(organizationId, new Date(0));
          expect(recent.map(({ message }) => message)).toEqual([ref]);
          expect(
            yield* store.recent(
              organizationId,
              { ...ref, id: "2.0" },
              ["bug"],
              new Date(0),
              10
            )
          ).toEqual([ref]);
        })
    );

    it.effect(
      "LG-07: a legacy row never counts as the same text, a write without text leaves it alone, and the first write with text claims it once",
      () =>
        Effect.gen(function* () {
          const { organizationId } = yield* seedOrganization("legacy-seen");
          const store = yield* LabelStore;
          const ref: MessageRef = {
            source: "chat",
            conversationId: "chcv_legacy_seen",
            id: "1.0",
          };
          yield* legacyRow(organizationId, ref);

          expect(yield* store.seen(organizationId, ref, TEXT)).toBe("changed");
          expect(
            yield* store.insert(
              organizationId,
              label({ message: ref, type: "bug" }),
              null,
              new Date()
            )
          ).toBe(false);
          expect(yield* store.seen(organizationId, ref, TEXT)).toBe("changed");

          const claim = store.insert(
            organizationId,
            label({ message: ref, type: "question" }),
            null,
            new Date(),
            { text: TEXT }
          );
          expect(yield* claim).toBe(true);
          expect(yield* claim).toBe(false);
          expect(yield* store.seen(organizationId, ref, TEXT)).toBe("same");
          expect(yield* store.seen(organizationId, ref, EDITED)).toBe(
            "changed"
          );
          const [after] = yield* store.of(organizationId, [ref]);
          expect(after?.type).toBe("question");
        })
    );

    it.effect(
      "LG-07: a message nobody labelled is new, and another organization's legacy row is invisible",
      () =>
        Effect.gen(function* () {
          const mine = yield* seedOrganization("legacy-mine");
          const theirs = yield* seedOrganization("legacy-theirs");
          const store = yield* LabelStore;
          const ref: MessageRef = {
            source: "chat",
            conversationId: "chcv_legacy_tenant",
            id: "1.0",
          };
          yield* legacyRow(theirs.organizationId, ref);
          expect(yield* store.of(mine.organizationId, [ref])).toEqual([]);
          expect(yield* store.since(mine.organizationId, new Date(0))).toEqual(
            []
          );
          expect(yield* store.of(theirs.organizationId, [ref])).toHaveLength(1);
        })
    );
  }
);
