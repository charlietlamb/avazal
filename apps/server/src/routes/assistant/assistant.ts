import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { listOwed, markOwed } from "./owed";
import { listTracking } from "./tracking";

export const AssistantApiLive = HttpApiBuilder.group(
  AvazalApi,
  "assistant",
  (handlers) =>
    handlers
      .handle("owed", ({ urlParams }) => listOwed(urlParams))
      .handle("markOwed", ({ payload }) => markOwed(payload))
      .handle("tracking", () => listTracking)
);
