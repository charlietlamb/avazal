import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { readSettings, writeSettings } from "../settings/sections";

export const PublicSettingsLive = HttpApiBuilder.group(
  PublicApi,
  "settings",
  (handlers) =>
    handlers
      .handle("get", ({ payload }) =>
        delegate((api) => readSettings(api, payload.timeZone))
      )
      .handle("update", ({ payload }) =>
        delegate((api) =>
          Effect.zipRight(
            writeSettings(api, payload),
            readSettings(api, undefined)
          )
        )
      )
);
