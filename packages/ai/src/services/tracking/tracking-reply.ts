import {
  DraftFailed,
  type ReplyDraft,
  TrackingReply,
} from "@avazal/ambient/ports/tracking-reply";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { Effect, Layer, Schema } from "effect";
import { DraftModel } from "../drafts/draft-model";
import { retryOnce } from "../drafts/retry-once";
import { checkReply } from "./reply-check";
import { type ReplyFacts, TrackingFacts } from "./reply-facts";
import { replyPrompt } from "./reply-prompt";

const ReplyOutput = Schema.Struct({ body: Schema.String });

class ReplyRejected extends Schema.TaggedError<ReplyRejected>()(
  "ReplyRejected",
  { rule: Schema.String }
) {}

export const draftReply = (facts: ReplyFacts) =>
  Effect.gen(function* () {
    const model = yield* DraftModel;
    const attempt = model
      .object({
        task: "tracking_reply",
        name: "tracking_reply",
        prompt: replyPrompt(facts),
        schema: ReplyOutput,
      })
      .pipe(
        Effect.flatMap(({ body }) =>
          checkReply(body, facts).pipe(
            Effect.mapError((rule) => new ReplyRejected({ rule }))
          )
        )
      );
    const text = yield* retryOnce(
      attempt,
      (error) => error._tag !== "DraftModelFailed"
    ).pipe(
      Effect.mapError(
        (error) =>
          new DraftFailed({
            message:
              error._tag === "ReplyRejected"
                ? `reply broke ${error.rule}`
                : error.reason,
          })
      )
    );
    return { text } satisfies ReplyDraft;
  });

export const TrackingReplyLive = Layer.effect(
  TrackingReply,
  Effect.gen(function* () {
    const facts = yield* TrackingFacts;
    const model = yield* DraftModel;
    const draft = (tracking: TrackingView) =>
      facts
        .facts(tracking)
        .pipe(
          Effect.flatMap(draftReply),
          Effect.provideService(DraftModel, model),
          Effect.withSpan("TrackingReply.draft")
        );
    return TrackingReply.of({ draft });
  })
);
