import type { FileBody } from "@avazal/chat/ports/chat-provider-types";
import { Transient } from "@avazal/schema/providers/errors";
import { transientBackoff } from "@avazal/schema/providers/retry";
import type { HttpClient, HttpClientRequest } from "@effect/platform";
import type { HttpClientResponse } from "@effect/platform/HttpClientResponse";
import { Duration, Effect, Stream } from "effect";

const HEADERS_TIMEOUT = Duration.seconds(12);
const CDN_RETRIES = 2;

export type Fetched =
  | { readonly _tag: "Served"; readonly body: FileBody }
  | { readonly _tag: "Refused"; readonly status: number };

export interface FetchPlan {
  readonly expectHtml: boolean;
}

const failed = (reason: string) => new Transient({ reason });

const retryable = (status: number) => status === 429 || status >= 500;

/* Slack answers an expired or unauthorised file URL with a redirect to its sign-in page, which arrives as a 200 HTML document. */
const signInPage = (response: HttpClientResponse, plan: FetchPlan) =>
  !plan.expectHtml &&
  (response.headers["content-type"] ?? "").startsWith("text/html");

const lengthOf = (response: HttpClientResponse) => {
  const length = Number(response.headers["content-length"]);
  return Number.isInteger(length) && length >= 0 ? length : null;
};

const streamed = (response: HttpClientResponse): FileBody => ({
  bytes: response.stream.pipe(
    Stream.mapError(() => failed("slack file stream failed"))
  ),
  contentLength: lengthOf(response),
  contentRange:
    response.status === 206
      ? (response.headers["content-range"] ?? null)
      : null,
  contentType: response.headers["content-type"] ?? null,
});

const fetchOnce = (
  http: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
  plan: FetchPlan
): Effect.Effect<Fetched, Transient> =>
  Effect.gen(function* () {
    const response = yield* http.execute(request).pipe(
      Effect.mapError(() => failed("slack file unreachable")),
      Effect.timeoutFail({
        duration: HEADERS_TIMEOUT,
        onTimeout: () => failed("slack file timed out"),
      })
    );
    yield* Effect.annotateCurrentSpan("status", response.status);
    if (retryable(response.status)) {
      return yield* failed(`slack file ${response.status}`);
    }
    if (
      response.status < 200 ||
      response.status >= 300 ||
      signInPage(response, plan)
    ) {
      return { _tag: "Refused", status: response.status } as const;
    }
    return { _tag: "Served", body: streamed(response) } as const;
  }).pipe(Effect.withSpan("SlackFiles.fetchOnce"));

export const fetchFile = (
  http: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
  plan: FetchPlan
) =>
  fetchOnce(http, request, plan).pipe(
    Effect.retry(transientBackoff(CDN_RETRIES)),
    Effect.withSpan("SlackFiles.fetch")
  );
