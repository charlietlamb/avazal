import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";
import {
  DraftEdits,
  DraftEditsLive,
} from "../../src/services/assistant/draft-edit";
import { DraftSend } from "../../src/services/assistant/draft-send";
import {
  fakes,
  ISSUE,
  PR,
  PR_KEY,
  REPLY,
  ShippingTestLive,
  shippingWorld,
} from "./support/shipping";

const forEdit = (...args: Parameters<typeof DraftEdits.Service.forEdit>) =>
  Effect.flatMap(DraftEdits, (edits) => edits.forEdit(...args));

it.live(DraftEditsLive.pipe(Layer.provideMerge(ShippingTestLive)), 60_000)(
  "DraftEdits",
  (it) => {
    it.effect(
      "the draft's owner gets the drafted reply, the ask and the PR that fixed it",
      () =>
        Effect.gen(function* () {
          const w = yield* shippingWorld("edit-owner", "maya");
          yield* w.ship(PR);
          const draftId = yield* w.draftId(PR_KEY);
          const edit = Option.getOrThrow(yield* forEdit(w.maya, draftId));
          expect(edit).toMatchObject({
            ask: {
              source: "chat",
              conversationId: w.message.conversationId,
              id: w.message.messageId,
            },
            draftId,
            reply: REPLY,
            channel: "C0EFFECTS",
            fixedBy: "PR #12",
          });
          expect(edit.quote.length).toBeGreaterThan(0);
        })
    );

    it.effect("an issue-closed draft names the linked Linear issue", () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("edit-issue", "maya");
        yield* w.ship(ISSUE);
        const draftId = yield* w.draftId("issue:lin_export");
        expect(
          Option.map(yield* forEdit(w.maya, draftId), ({ fixedBy }) => fixedBy)
        ).toEqual(Option.some("the linked Linear issue"));
      })
    );

    it.effect(
      "anyone else, even in the same organization, opens nothing for that draft",
      () =>
        Effect.gen(function* () {
          const w = yield* shippingWorld("edit-other", "maya");
          yield* w.ship(PR);
          const draftId = yield* w.draftId(PR_KEY);
          expect(yield* forEdit(w.owner, draftId)).toEqual(Option.none());
          expect(yield* forEdit(w.maya, "chdr_forged")).toEqual(Option.none());
        })
    );

    it.effect("once the reply is sent, Edit opens nothing", () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("edit-sent", "maya");
        yield* w.ship(PR);
        const draftId = yield* w.draftId(PR_KEY);
        yield* Effect.flatMap(DraftSend, (sender) =>
          sender.send(w.maya, { draftId, body: "Edited and sent." })
        );
        expect(fakes.sent.map(({ content }) => content)).toEqual([
          "Edited and sent.",
        ]);
        expect(yield* forEdit(w.maya, draftId)).toEqual(Option.none());
      })
    );
  }
);
