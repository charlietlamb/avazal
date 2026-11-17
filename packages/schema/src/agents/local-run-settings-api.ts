import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Authentication } from "../principal";
import { LocalRunSettings } from "./local-run-access";

export const LOCAL_RUN_SETTINGS_PATH = "/v1/agents/settings/local-runs";

export class LocalRunSettingsApi extends HttpApiGroup.make("localRunSettings")
  .add(
    HttpApiEndpoint.get("get", LOCAL_RUN_SETTINGS_PATH).addSuccess(
      LocalRunSettings
    )
  )
  .add(
    HttpApiEndpoint.put("put", LOCAL_RUN_SETTINGS_PATH)
      .setPayload(LocalRunSettings)
      .addSuccess(LocalRunSettings)
  )
  .middleware(Authentication) {}
