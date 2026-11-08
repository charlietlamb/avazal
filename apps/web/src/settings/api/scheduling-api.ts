import { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const PATH = "/v1/scheduling/preferences";

export const fetchSchedulingPreferences = (signal?: AbortSignal) =>
  requestJson(
    SchedulingPreferences,
    `${PATH}?${new URLSearchParams({ timeZone: browserTimeZone() })}`,
    { signal }
  );

export const putSchedulingPreferences = (preferences: SchedulingPreferences) =>
  requestJson(SchedulingPreferences, PATH, jsonBody("PUT", preferences));

export const rememberBrowserTimeZone = () =>
  request("/v1/scheduling/time-zone", {
    ...jsonBody("PUT", { timeZone: browserTimeZone() }),
    keepalive: true,
  }).catch(() => undefined);
