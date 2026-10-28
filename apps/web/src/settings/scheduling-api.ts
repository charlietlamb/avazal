import { SchedulingPreferences } from "@avazal/schema/scheduling";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const PATH = "/v1/scheduling/preferences";

const decodePreferences = Schema.decodeUnknownSync(SchedulingPreferences);

export const fetchSchedulingPreferences = async (signal?: AbortSignal) =>
  decodePreferences(
    await (
      await request(
        `${PATH}?${new URLSearchParams({ timeZone: browserTimeZone() })}`,
        { signal }
      )
    ).json()
  );

export const putSchedulingPreferences = async (
  preferences: SchedulingPreferences
) =>
  decodePreferences(
    await (await request(PATH, jsonBody("PUT", preferences))).json()
  );

export const rememberBrowserTimeZone = () =>
  request("/v1/scheduling/time-zone", {
    ...jsonBody("PUT", { timeZone: browserTimeZone() }),
    keepalive: true,
  }).catch(() => undefined);
