import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { LocalRunSettings } from "./local-run-access";

export const LOCAL_RUN_SETTINGS_PATH = "/v1/agents/settings/local-runs";

export class LocalRunMembersInvalid extends Schema.TaggedError<LocalRunMembersInvalid>()(
  "LocalRunMembersInvalid",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class LocalRunSettingsApi extends HttpApiGroup.make("localRunSettings")
  .add(
    HttpApiEndpoint.get("get", LOCAL_RUN_SETTINGS_PATH).addSuccess(
      LocalRunSettings
    )
  )
  .add(
    HttpApiEndpoint.put("put", LOCAL_RUN_SETTINGS_PATH)
      .setPayload(LocalRunSettings)
      .addError(LocalRunMembersInvalid)
      .addSuccess(LocalRunSettings)
  )
  .middleware(Authentication) {}
