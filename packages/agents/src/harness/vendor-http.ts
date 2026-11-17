import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import { Clock, Duration, Effect, flow, Schema, type Scope } from "effect";
import { type HarnessError, harnessError, statusError } from "./harness-error";

const CALL_TIMEOUT = Duration.seconds(30);

export interface VendorOptions {
  readonly baseUrl: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly vendor: string;
}

export interface VendorHttp {
  readonly json: <A, I>(
    request: HttpClientRequest.HttpClientRequest,
    schema: Schema.Schema<A, I>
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
  { vendor, baseUrl, headers }: VendorOptions
): VendorHttp => {
  const client = http.pipe(
    HttpClient.mapRequest(
      flow(
        HttpClientRequest.prependUrl(baseUrl),
        HttpClientRequest.setHeaders(headers)
      )
    )
  );
  const unreachable = () =>
    harnessError("unavailable", `${vendor} unreachable`);

  const open = (request: HttpClientRequest.HttpClientRequest) =>
    client.execute(request).pipe(
      Effect.mapError(unreachable),
      Effect.filterOrElse(
        (response) => response.status < 300,
        (response) =>
          Effect.flatMap(Clock.currentTimeMillis, (now) =>
            Effect.fail(
              statusError(vendor, response.status, response.headers, now)
            )
          )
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
    json: (request, schema) =>
      finish(
        Effect.flatMap(open(request), (response) =>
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
