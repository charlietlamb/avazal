import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { trackingSend } from "./drafts";
import { owedList, owedMark } from "./owed";
import { settingsUpdate } from "./settings";
import { trackingClaim, trackingLink, trackingStart } from "./tracking";

export const PublicAssistantLive = HttpApiBuilder.group(
  PublicApi,
  "assistant",
  (handlers) =>
    handlers
      .handle("list", () => owedList)
      .handle("mark", () => owedMark)
      .handle("claim", ({ payload }) => trackingClaim(payload))
      .handle("start", ({ payload }) => trackingStart(payload))
      .handle("link", ({ payload }) => trackingLink(payload))
      .handle("send", ({ payload }) => trackingSend(payload))
      .handle("update", ({ payload }) => settingsUpdate(payload))
);
