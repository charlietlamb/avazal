import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { makeFeatureGate } from "../../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../../workspace-features/workspace-features";
import { trackingSend } from "./drafts";
import { owedList, owedMark } from "./owed";
import { settingsUpdate } from "./settings";
import { trackingClaim, trackingLink, trackingStart } from "./tracking";

export const PublicAssistantLive = HttpApiBuilder.group(
  PublicApi,
  "assistant",
  (handlers) =>
    Effect.gen(function* () {
      const gated = yield* makeFeatureGate("assistant");
      return handlers
        .handle("list", ({ payload }) => gated(owedList(payload)))
        .handle("mark", ({ payload }) => gated(owedMark(payload)))
        .handle("claim", ({ payload }) => gated(trackingClaim(payload)))
        .handle("start", ({ payload }) => gated(trackingStart(payload)))
        .handle("link", ({ payload }) => gated(trackingLink(payload)))
        .handle("send", ({ payload }) => gated(trackingSend(payload)))
        .handle("update", ({ payload }) => gated(settingsUpdate(payload)));
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
