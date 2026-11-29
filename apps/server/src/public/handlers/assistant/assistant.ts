import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { trackingSend } from "./drafts";
import { owedList, owedMark } from "./owed";
import { settingsUpdate } from "./settings";
import { trackingClaim, trackingStart } from "./tracking";

export const PublicAssistantLive = HttpApiBuilder.group(
  PublicApi,
  "assistant",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) => owedList(payload))
      .handle("mark", ({ payload }) => owedMark(payload))
      .handle("claim", ({ payload }) => trackingClaim(payload))
      .handle("start", () => trackingStart)
      .handle("send", () => trackingSend)
      .handle("update", ({ payload }) => settingsUpdate(payload))
);
