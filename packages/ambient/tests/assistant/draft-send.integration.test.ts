import { expect } from "bun:test";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { draftIdOf } from "../../src/domain/assistant/draft-id";
import { DraftSend } from "../../src/services/assistant/draft-send";
import { tagOf } from "../support/effects-harness";
import {
  fakes,
  PR,
  PR_KEY,
  REPLY,
  ShippingTestLive,
  shippingWorld,
  typed,
} from "./support/shipping";

const shipped = (slug: string) =>
  Effect.gen(function* () {
    const w = yield* shippingWorld(slug, "maya");
    yield* w.ship(PR);
    yield* w.delivered(PR_KEY);
    const draftId = yield* w.draftId(PR_KEY);
    const sender = yield* DraftSend;
    return { ...w, draftId, sender };
  });

const dmTitles = () => fakes.dms.map((dm) => dm.message.text);

it.live(ShippingTestLive, 60_000)("DraftSend", (it) => {
  it.effect(
    "Send posts the drafted reply once, as the owner, in the ask's thread, then clears the draft and marks the DM sent",
    () =>
      Effect.gen(function* () {
        const w = yield* shipped("send-once");
        yield* w.sender.send(w.maya, { draftId: w.draftId });
        expect(fakes.sent).toEqual([
          {
            content: REPLY,
            conversationId: w.message.conversationId,
            threadRootId: w.message.messageId,
            userId: w.maya.userId,
          },
        ]);
        expect(fakes.told).toEqual([w.draftId]);
        expect(yield* w.threadDrafts(w.maya)).toEqual([]);
        expect(dmTitles()).toEqual(["Sent in <#C0EFFECTS>"]);
        expect(fakes.dms[0]?.ref).toMatchObject({
          workspaceId: w.workspaceId,
          channel: "D0MAYA",
          ts: "5.000100",
        });
      })
  );

  it.effect("a double click posts once", () =>
    Effect.gen(function* () {
      const w = yield* shipped("send-twice");
      const results = yield* Effect.all(
        [
          Effect.either(w.sender.send(w.maya, { draftId: w.draftId })),
          Effect.either(w.sender.send(w.maya, { draftId: w.draftId })),
        ],
        { concurrency: "unbounded" }
      );
      expect(fakes.sent.length).toBe(1);
      expect(fakes.told.length).toBe(1);
      expect(results.filter((result) => result._tag === "Left").length).toBe(1);
    })
  );

  it.effect(
    "DR-06: Edit submit saves the edited text and sends it once, and the DM says sent",
    () =>
      Effect.gen(function* () {
        const w = yield* shipped("send-edit");
        const edited = "Fixed and rolling out, thanks for the patience!";
        yield* typed(
          w.maya,
          w.message.conversationId,
          w.message.messageId,
          plainRichText(edited)
        );
        yield* w.sender.send(w.maya, { draftId: w.draftId, body: edited });
        expect(
          yield* tagOf(
            w.sender.send(w.maya, { draftId: w.draftId, body: edited })
          )
        ).toBe("TrackingNotFound");
        expect(fakes.sent.map((sent) => sent.content)).toEqual([edited]);
        expect(yield* w.threadDrafts(w.maya)).toEqual([]);
        expect(dmTitles()).toEqual(["Sent in <#C0EFFECTS>"]);
      })
  );

  it.effect(
    "DR-07: a rejected send returns Rejected, keeps the draft and puts the reason in the DM",
    () =>
      Effect.gen(function* () {
        const w = yield* shipped("send-gone");
        fakes.rejectSend = "That thread was deleted.";
        expect(
          yield* tagOf(w.sender.send(w.maya, { draftId: w.draftId }))
        ).toBe("Rejected");
        expect(fakes.told).toEqual([]);
        expect(yield* w.threadDrafts(w.maya)).toEqual([
          {
            source: "assistant",
            text: REPLY,
            threadRootId: w.message.messageId,
          },
        ]);
        expect(dmTitles()).toEqual(["Couldn't send your reply"]);
        expect(JSON.stringify(fakes.dms[0]?.message.blocks)).toContain(
          "That thread was deleted."
        );
      })
  );

  it.effect("someone other than the owner can't send the owner's draft", () =>
    Effect.gen(function* () {
      const w = yield* shipped("send-other");
      expect(yield* tagOf(w.sender.send(w.owner, { draftId: w.draftId }))).toBe(
        "TrackingNotFound"
      );
      yield* typed(
        w.owner,
        w.message.conversationId,
        w.message.messageId,
        plainRichText("posting on maya's behalf")
      );
      expect(
        yield* tagOf(
          w.sender.send(w.owner, {
            draftId: w.draftId,
            body: "posting on maya's behalf",
          })
        )
      ).toBe("TrackingNotFound");
      expect(fakes.sent).toEqual([]);
      expect((yield* w.threadDrafts(w.maya)).length).toBe(1);
    })
  );

  it.effect("a forged or unknown draft id is not found and posts nothing", () =>
    Effect.gen(function* () {
      const w = yield* shipped("send-forged");
      const forged = draftIdOf({
        conversationId: w.message.conversationId,
        messageId: w.message.messageId,
        shipment: "pr:acme/app#99",
      });
      expect(yield* tagOf(w.sender.send(w.maya, { draftId: forged }))).toBe(
        "TrackingNotFound"
      );
      expect(
        yield* tagOf(w.sender.send(w.maya, { draftId: "chdr_not-base64" }))
      ).toBe("TrackingNotFound");
      expect(fakes.sent).toEqual([]);
    })
  );

  it.effect("Send without a body never posts the member's own draft", () =>
    Effect.gen(function* () {
      const w = yield* shipped("send-own");
      yield* typed(
        w.maya,
        w.message.conversationId,
        w.message.messageId,
        plainRichText("my own words")
      );
      expect(yield* tagOf(w.sender.send(w.maya, { draftId: w.draftId }))).toBe(
        "TrackingNotFound"
      );
      expect(fakes.sent).toEqual([]);
      expect(Option.isSome(yield* w.notice(PR_KEY))).toBe(true);
    })
  );
});
