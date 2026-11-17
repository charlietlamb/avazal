import { LocalRunSettings } from "@avazal/schema/agents/local-run-access";
import { LOCAL_RUN_SETTINGS_PATH } from "@avazal/schema/agents/local-run-settings-api";
import { jsonBody, requestJson } from "@/lib/network/api";

export const fetchLocalRunSettings = (signal?: AbortSignal) =>
  requestJson(LocalRunSettings, LOCAL_RUN_SETTINGS_PATH, { signal });

export const putLocalRunSettings = (settings: LocalRunSettings) =>
  requestJson(
    LocalRunSettings,
    LOCAL_RUN_SETTINGS_PATH,
    jsonBody("PUT", settings)
  );
