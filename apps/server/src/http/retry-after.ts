import { Option, Schema } from "effect";

const RETRY_AFTER_SECONDS = 5;

const RETRYABLE: ReadonlySet<number> = new Set([429, 503]);

const decodeHint = Schema.decodeUnknownOption(
  Schema.Struct({ retryAfterSeconds: Schema.NonNegative.pipe(Schema.finite()) })
);

type Fetch = (request: Request) => Promise<Response>;

const hintedSeconds = async (response: Response) => {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    return RETRY_AFTER_SECONDS;
  }
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return Option.match(decodeHint(body), {
    onNone: () => RETRY_AFTER_SECONDS,
    onSome: ({ retryAfterSeconds }) =>
      Math.max(1, Math.ceil(retryAfterSeconds)),
  });
};

export const withRetryAfter =
  (fetch: Fetch): Fetch =>
  async (request) => {
    const response = await fetch(request);
    if (
      !RETRYABLE.has(response.status) ||
      response.headers.has("retry-after")
    ) {
      return response;
    }
    const headers = new Headers(response.headers);
    headers.set("retry-after", String(await hintedSeconds(response)));
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
