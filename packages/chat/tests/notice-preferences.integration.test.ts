import { expect } from "bun:test";
import { KeyRotation } from "@avazal/crypto/rotation/key-rotation";
import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { Database } from "@avazal/db/client";
import { WorkspaceKeyRotationLive } from "@avazal/db/keys/workspace-key-rotation-live";
import { chatDelivery } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Deferred, Effect, Fiber, Layer } from "effect";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import {
  deliveryKey,
  NoticeOffers,
  NoticeOffersLive,
} from "../src/repositories/notices/notice-offers";
import { NoticeReadsLive } from "../src/repositories/notices/notice-reads";
import { ChatSealedTables } from "../src/repositories/sealing/sealed-registry";
import { ChatTestLive } from "./chat-fixtures";

const Harness = Layer.merge(
  NoticeOffersLive,
  WorkspaceKeyRotationLive(sealedRegistry(ChatSealedTables))
).pipe(Layer.provide(NoticeReadsLive), Layer.provideMerge(ChatTestLive));

it.live(Harness, 30_000)("notification preferences and offers", (it) => {
  it.effect("preserves a queued notice across organization key rotation", () =>
    Effect.gen(function* () {
      const session = yield* seedOrganization("notice-rotation");
      const preferences = yield* ChatPreferencesStore;
      const offers = yield* NoticeOffers;
      const rotation = yield* KeyRotation;
      const before = yield* preferences.get(session);
      const notice = {
        id: "rotate-queued-notice",
        reason: "reminder",
        path: "/w/chat",
        place: null,
        delivery: "native",
        inApp: false,
        title: "Reminder",
        body: "Private preview",
        at: new Date(yield* Clock.currentTimeMillis),
      } as const;

      expect(
        yield* preferences.withCurrentNotificationPreferences(
          session,
          before,
          (tx) => offers.offer(tx, session, notice)
        )
      ).toBe(true);

      const ticket = yield* rotation.start(orgScope(session.organizationId));
      expect(yield* rotation.step(ticket, 10)).toEqual({
        _tag: "Resealed",
        rows: 1,
      });
      expect(yield* offers.retryable(session)).toEqual([notice]);
    })
  );

  it.effect("serializes a preference write with an in-flight offer", () =>
    Effect.gen(function* () {
      const session = yield* seedOrganization("notice-preference-race");
      const preferences = yield* ChatPreferencesStore;
      const offers = yield* NoticeOffers;
      const db = yield* Database;
      const before = yield* preferences.get(session);
      const at = new Date(yield* Clock.currentTimeMillis);
      const notice = {
        id: "preference-race",
        reason: "reminder",
        path: "/w/chat",
        place: null,
        delivery: "native",
        inApp: false,
        title: "Reminder",
        body: "Private preview",
        at,
      } as const;
      const locked = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const offering = yield* preferences
        .withCurrentNotificationPreferences(session, before, (tx) =>
          Deferred.succeed(locked, undefined).pipe(
            Effect.andThen(Deferred.await(release)),
            Effect.andThen(offers.offer(tx, session, notice))
          )
        )
        .pipe(Effect.fork);
      yield* locked;
      const writing = yield* preferences
        .set(session, { showPreview: false })
        .pipe(Effect.fork);
      yield* Deferred.succeed(release, undefined);

      expect(yield* Fiber.join(offering)).toBe(true);
      const after = yield* Fiber.join(writing);
      expect(after.showPreview).toBe(false);
      const rows = yield* Effect.promise(() =>
        db
          .select({ payload: chatDelivery.noticePayload })
          .from(chatDelivery)
          .where(
            eq(
              chatDelivery.deliveryId,
              deliveryKey(session, notice.id).deliveryId
            )
          )
      );
      expect(rows).toEqual([{ payload: null }]);
      expect(yield* offers.retryable(session)).toEqual([]);
      expect(
        yield* preferences.withCurrentNotificationPreferences(
          session,
          before,
          () => Effect.dieMessage("the stale write must not run")
        )
      ).toBe(false);
      expect(
        yield* preferences.withCurrentNotificationPreferences(
          session,
          after,
          (tx) =>
            offers.offer(tx, session, { ...notice, id: "redacted", body: "" })
        )
      ).toBe(true);
      expect(yield* offers.retryable(session)).toEqual([
        { ...notice, id: "redacted", body: "" },
      ]);
    })
  );
});
