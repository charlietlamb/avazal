import { Effect } from "effect";

const LOOPBACK_SUFFIX = ".localhost";

export const post = (
  target: string,
  body: Uint8Array | string,
  headers: Record<string, string>
) => {
  const url = new URL(target);
  const host = url.host;
  if (url.hostname.endsWith(LOOPBACK_SUFFIX)) {
    url.hostname = "127.0.0.1";
  }
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers, host },
    body: typeof body === "string" ? body : Buffer.from(body),
  });
};

export const send = (
  url: string,
  body: Uint8Array,
  headers: Readonly<Record<string, string>>
) =>
  Effect.tryPromise(() => post(url, body, { ...headers })).pipe(
    Effect.filterOrFail(
      (response) => response.ok,
      (response) => new Error(`${url} answered ${response.status}`)
    ),
    Effect.retry({ times: 3 }),
    Effect.asVoid,
    Effect.orDie
  );
