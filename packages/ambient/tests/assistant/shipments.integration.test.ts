import { expect } from "bun:test";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { draftRefOf } from "../../src/domain/assistant/draft-id";
import { Shipments } from "../../src/ports/shipments";
import {
  fakes,
  ISSUE,
  PR,
  PR_KEY,
  REPLY,
  ShippingTestLive,
  shippingWorld,
  typed,
} from "./support/shipping";

it.live(ShippingTestLive, 60_000)("Shipments", (it) => {
  it.effect(
    "a merged PR drafts the owner's reply in the ask's thread and DMs them a ready draft",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-pr", "maya");
        yield* w.ship(PR);
        expect(Option.getOrThrow(yield* w.notice(PR_KEY))).toMatchObject({
          _tag: "Notify",
          template: "draft_ready",
          who: w.maya.memberId,
          draftState: "placed",
        });
        expect(Option.getOrNull(draftRefOf(yield* w.draftId(PR_KEY)))).toEqual({
          conversationId: w.message.conversationId,
          messageId: w.message.messageId,
          shipment: PR_KEY,
        });
        expect(yield* w.threadDrafts(w.maya)).toEqual([
          {
            source: "assistant",
            text: REPLY,
            threadRootId: w.message.messageId,
          },
        ]);
        expect(yield* w.threadDrafts(w.owner)).toEqual([]);
      })
  );

  it.effect(
    "a completed Linear issue does the same for an issue-linked ask",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-issue", "maya");
        yield* w.ship(ISSUE);
        expect(Option.isSome(yield* w.notice("issue:lin_export"))).toBe(true);
        expect((yield* w.threadDrafts(w.maya)).length).toBe(1);
      })
  );

  it.effect(
    "DR-01: the owner's own draft in the thread is kept and the DM says one exists",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-dr01", "maya");
        yield* typed(
          w.maya,
          w.message.conversationId,
          w.message.messageId,
          plainRichText("still writing my reply")
        );
        yield* w.ship(PR);
        expect(Option.getOrThrow(yield* w.notice(PR_KEY))).toMatchObject({
          draftState: "exists",
        });
        expect(yield* w.threadDrafts(w.maya)).toEqual([
          {
            source: "avazal",
            text: "still writing my reply",
            threadRootId: w.message.messageId,
          },
        ]);
      })
  );

  it.effect(
    "DR-04: a second shipment on the same ask gets its own draft key and DM",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-dr04", "maya");
        yield* w.ship(PR);
        yield* w.ship(ISSUE);
        expect(Option.isSome(yield* w.notice(PR_KEY))).toBe(true);
        expect(Option.isSome(yield* w.notice("issue:lin_export"))).toBe(true);
        expect(fakes.drafted).toBe(2);
        expect((yield* w.threadDrafts(w.maya)).length).toBe(1);
      })
  );

  it.effect("DR-05: the same PR merged event twice drafts once", () =>
    Effect.gen(function* () {
      const w = yield* shippingWorld("ship-dr05", "maya");
      yield* w.ship(PR);
      yield* w.ship(PR);
      expect(fakes.drafted).toBe(1);
      expect((yield* w.threadDrafts(w.maya)).length).toBe(1);
    })
  );

  it.effect(
    "DR-08: a Linear issue reopened then completed again drafts once",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-dr08", "maya");
        yield* w.ship(ISSUE);
        yield* w.ship(ISSUE);
        expect(fakes.drafted).toBe(1);
      })
  );

  it.effect(
    "a failed draft sends no DM and leaves no draft, and the next shipment still drafts",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("ship-fail", "maya");
        fakes.failDraft = true;
        yield* w.ship(PR);
        expect(Option.isNone(yield* w.notice(PR_KEY))).toBe(true);
        expect(yield* w.threadDrafts(w.maya)).toEqual([]);
        yield* w.ship(PR);
        expect(Option.isSome(yield* w.notice(PR_KEY))).toBe(true);
        expect(fakes.drafted).toBe(2);
      })
  );

  it.effect("an ask with no owner, or already done, gets nothing", () =>
    Effect.gen(function* () {
      const unowned = yield* shippingWorld("ship-unowned", null);
      yield* unowned.ship(PR);
      expect(Option.isNone(yield* unowned.notice(PR_KEY))).toBe(true);
      const done = yield* shippingWorld("ship-done", "maya", "done");
      yield* done.ship(PR);
      expect(Option.isNone(yield* done.notice(PR_KEY))).toBe(true);
      expect(fakes.drafted).toBe(0);
    })
  );

  it.effect("another organization's merge never touches this ask", () =>
    Effect.gen(function* () {
      const w = yield* shippingWorld("ship-tenant", "maya");
      const shipments = yield* Shipments;
      yield* shipments.shipped("org_someone_else", PR);
      expect(Option.isNone(yield* w.notice(PR_KEY))).toBe(true);
      expect(fakes.shipped).toBe(0);
      expect(fakes.drafted).toBe(0);
    })
  );
});
