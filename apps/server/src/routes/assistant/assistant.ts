import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { listOwed, markOwed } from "./owed";
import { claimOwed, listTracking } from "./tracking";

export const AssistantApiLive = HttpApiBuilder.group(
  AvazalApi,
  "assistant",
  (handlers) =>
    handlers
      .handle("owed", ({ urlParams }) => listOwed(urlParams))
      .handle("markOwed", ({ path, payload }) => markOwed(path, payload))
      .handle("claimOwed", ({ path }) => claimOwed(path))
      .handle("tracking", ({ urlParams }) => listTracking(urlParams))
);
