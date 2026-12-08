import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Duration,
  Effect,
  Option,
  Redacted,
  Schema,
  type Scope,
} from "effect";
import type { TokenSource } from "./harness";
import { type HarnessError, harnessError, statusError } from "./harness-error";

const CALL_TIMEOUT = Duration.seconds(30);

const VendorMessage = Schema.Struct({
  message: Schema.NonEmptyTrimmedString,
  _tag: Schema.optional(Schema.String),
});

const detailOf = (response: HttpClientResponse.HttpClientResponse) =>
  response.json.pipe(
    Effect.flatMap(Schema.decodeUnknown(VendorMessage)),
    Effect.option
  );

type Headers = Readonly<Record<string, string>>;

export interface VendorOptions {
  readonly authorize: (token: string) => Headers;
  readonly baseUrl: string;
  readonly headers?: Headers;
  readonly token: TokenSource;
  readonly vendor: string;
}

export const bearer = (token: string): Headers => ({
  authorization: `Bearer ${token}`,
});

export interface VendorHttp {
  readonly json: <A, I>(
    request: HttpClientRequest.HttpClientRequest,
    schema: Schema.Schema<A, I>,
    options?: { readonly omitErrorDetail?: boolean }
  ) => Effect.Effect<A, HarnessError>;
  readonly open: (
    request: HttpClientRequest.HttpClientRequest
  ) => Effect.Effect<
    HttpClientResponse.HttpClientResponse,
    HarnessError,
    Scope.Scope
  >;
  readonly send: (
    request: HttpClientRequest.HttpClientRequest
  ) => Effect.Effect<void, HarnessError>;
  readonly vendor: string;
}

export const vendorHttp = (
  http: HttpClient.HttpClient,
  { vendor, baseUrl, headers = {}, token, authorize }: VendorOptions
): VendorHttp => {
  const client = http.pipe(
    HttpClient.mapRequestEffect((request) =>
      Effect.map(token, (secret) =>
        request.pipe(
          HttpClientRequest.prependUrl(baseUrl),
          HttpClientRequest.setHeaders({
            ...headers,
            ...authorize(Redacted.value(secret)),
          })
        )
      )
    )
  );
  const unreachable = () =>
    harnessError("unavailable", `${vendor} unreachable`);

  const open = (
    request: HttpClientRequest.HttpClientRequest,
    omitErrorDetail = false
  ) =>
    client.execute(request).pipe(
      Effect.catchTags({
        RequestError: () => Effect.fail(unreachable()),
        ResponseError: () => Effect.fail(unreachable()),
      }),
      Effect.filterOrElse(
        (response) => response.status < 300,
        (response) =>
          Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis;
            const detail = omitErrorDetail
              ? Option.none()
              : yield* detailOf(response);
            return yield* statusError(
              vendor,
              response.status,
              response.headers,
              now,
              Option.map(detail, ({ message }) => message),
              Option.isSome(detail) ? detail.value._tag : undefined
            );
          })
      ),
      Effect.tapError((error) =>
        Effect.logWarning("vendor call failed").pipe(
          Effect.annotateLogs({ vendor, reason: error.message })
        )
      )
    );

  const finish = <A>(effect: Effect.Effect<A, HarnessError, Scope.Scope>) =>
    effect.pipe(
      Effect.scoped,
      Effect.timeoutFail({
        duration: CALL_TIMEOUT,
        onTimeout: () => harnessError("unavailable", `${vendor} timed out`),
      }),
      Effect.withSpan(`${vendor}.call`)
    );

  return {
    vendor,
    open,
    json: (request, schema, options) =>
      finish(
        Effect.flatMap(open(request, options?.omitErrorDetail), (response) =>
          response.json.pipe(
            Effect.flatMap(Schema.decodeUnknown(schema)),
            Effect.mapError(() =>
              harnessError("rejected", `${vendor} sent an unexpected body`)
            )
          )
        )
      ),
    send: (request) => finish(Effect.asVoid(open(request))),
  };
};
