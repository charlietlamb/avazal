import { Data, Effect } from "effect";
import { absorbCookies, apiHeaders } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";

class DeviceRequestFailed extends Data.TaggedError("DeviceRequestFailed")<{
  readonly path: string;
  readonly cause: unknown;
}> {}

class DeviceRequestRejected extends Data.TaggedError("DeviceRequestRejected")<{
  readonly path: string;
  readonly status: number;
}> {}

export const makeDeviceApi = (
  apiUrl: string,
  jarReady: Promise<Pick<CookieJar, "header" | "merge">>
) => {
  const call = (path: string, init: RequestInit = {}) =>
    Effect.tryPromise({
      try: async (signal) => {
        const jar = await jarReady;
        const response = await fetch(new URL(path, apiUrl), {
          ...init,
          headers: {
            ...apiHeaders(jar),
            "content-type": "application/json",
            ...init.headers,
          },
          cache: "no-store",
          signal: init.signal ?? signal,
        });
        absorbCookies(jar, response);
        return response;
      },
      catch: (cause) => new DeviceRequestFailed({ path, cause }),
    });

  const write = (path: string, method: "POST" | "PUT", body: unknown) =>
    call(path, { method, body: JSON.stringify(body) }).pipe(
      Effect.flatMap((response) =>
        response.ok
          ? Effect.void
          : new DeviceRequestRejected({ path, status: response.status })
      )
    );

  return { call, write };
};
