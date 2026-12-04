import { busyRetryAfterSeconds } from "@avazal/schema/chat/api/chat";
import { Option, Schema } from "effect";

const RETRY_AFTER_SECONDS = 5;

const RETRYABLE: ReadonlySet<number> = new Set([429, 503]);
const REJECTED = 422;
const TOO_MANY_REQUESTS = 429;

const RetryHint = Schema.Struct({
  retryAfterSeconds: Schema.NonNegative.pipe(Schema.finite()),
});

const decodeHint = Schema.decodeUnknownOption(RetryHint);

type Fetch = (request: Request) => Promise<Response>;

const jsonOf = (response: Response): Promise<unknown> =>
  response.headers.get("content-type")?.includes("application/json")
    ? response
        .clone()
        .json()
        .catch(() => null)
    : Promise.resolve(null);

export const withRetryAfter =
  (fetch: Fetch): Fetch =>
  async (request) => {
    const response = await fetch(request);
    const shed = RETRYABLE.has(response.status);
    if (
      !(shed || response.status === REJECTED) ||
      response.headers.has("retry-after")
    ) {
      return response;
    }
    const body = await jsonOf(response);
    const hint = shed
      ? Option.map(
          decodeHint(body),
          ({ retryAfterSeconds }) => retryAfterSeconds
        )
      : busyRetryAfterSeconds(body);
    if (!shed && Option.isNone(hint)) {
      return response;
    }
    const seconds = Option.getOrElse(hint, () => RETRY_AFTER_SECONDS);
    const headers = new Headers(response.headers);
    headers.set("retry-after", String(Math.max(1, Math.ceil(seconds))));
    return new Response(
      response.body === null ? null : await response.bytes(),
      {
        status: shed ? response.status : TOO_MANY_REQUESTS,
        statusText: shed ? response.statusText : "Too Many Requests",
        headers,
      }
    );
  };
