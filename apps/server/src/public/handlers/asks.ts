import { DraftSend } from "@avazal/ambient/services/assistant/draft-send";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";
import { askRefOf, trackingOf } from "../automations/ask-ids";
import { owedList } from "../automations/owed";
import { updateAsk } from "../automations/update-ask";

export const PublicAsksLive = HttpApiBuilder.group(
  PublicApi,
  "asks",
  (handlers) =>
    Effect.gen(function* () {
      const gated = yield* makeFeatureGate("assistant");
      return handlers
        .handle("list", ({ payload }) =>
          gated(owedList(payload)).pipe(Effect.withSpan("PublicAsks.list"))
        )
        .handle("update", ({ payload }) =>
          gated(updateAsk(payload)).pipe(Effect.withSpan("PublicAsks.update"))
        )
        .handle("reply", ({ payload: { id, draft, body } }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              yield* askRefOf(id);
              const view = yield* (yield* DraftSend).send(member, {
                draftId: draft,
                ...(body === undefined ? {} : { body }),
              });
              return trackingOf(view);
            }).pipe(
              Effect.catchTags({
                Rejected: (error) =>
                  Effect.fail(
                    new TrackingNotFound({
                      message: `Couldn't send: ${error.reason}`,
                    })
                  ),
                WriteNotFound: () =>
                  Effect.fail(
                    new TrackingNotFound({
                      message: "That conversation is gone.",
                    })
                  ),
              })
            )
          ).pipe(Effect.withSpan("PublicAsks.reply"))
        );
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
