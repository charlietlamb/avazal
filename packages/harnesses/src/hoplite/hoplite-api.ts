import { HttpClientRequest } from "@effect/platform";
import { Clock, Effect, Option, Schema } from "effect";
import { type HarnessError, harnessError, statusError } from "../harness-error";
import type { VendorHttp } from "../vendor-http";

export interface HopliteCall {
  readonly body?: unknown;
  readonly idempotencyKey?: string;
  readonly method: "GET" | "POST";
  readonly path: string;
  readonly query?: Readonly<Record<string, string | number>>;
}

export interface HopliteApi {
  readonly json: <A, I>(
    call: HopliteCall,
    schema: Schema.Schema<A, I>
  ) => Effect.Effect<A, HarnessError>;
}

const unexpected = () =>
  harnessError("rejected", "Hoplite sent an unexpected body");

const requestOf = (call: HopliteCall) =>
  (call.method === "GET"
    ? HttpClientRequest.get(call.path)
    : HttpClientRequest.post(call.path).pipe(
        HttpClientRequest.bodyUnsafeJson(call.body ?? {})
      )
  ).pipe(
    HttpClientRequest.setUrlParams(call.query ?? {}),
    HttpClientRequest.setHeaders(
      call.idempotencyKey === undefined
        ? {}
        : { "idempotency-key": call.idempotencyKey }
    )
  );

export const restApi = (http: VendorHttp): HopliteApi => ({
  json: (call, schema) => http.json(requestOf(call), schema),
});

const McpReply = Schema.Struct({
  result: Schema.Struct({
    content: Schema.Array(Schema.Struct({ text: Schema.String })),
  }),
});

const ApiReply = Schema.parseJson(
  Schema.Struct({
    status: Schema.Number,
    body: Schema.Unknown,
    headers: Schema.optionalWith(
      Schema.Record({ key: Schema.String, value: Schema.String }),
      { default: () => ({}) }
    ),
  })
);

const ApiError = Schema.Struct({ error: Schema.String });

const toolCall = (call: HopliteCall) =>
  HttpClientRequest.post("/mcp").pipe(
    HttpClientRequest.setHeader(
      "accept",
      "application/json, text/event-stream"
    ),
    HttpClientRequest.bodyUnsafeJson({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "hoplite_call_api",
        arguments: {
          method: call.method,
          path: call.path,
          query: call.query,
          body: call.body,
          idempotency_key: call.idempotencyKey,
        },
      },
    })
  );

export const mcpApi = (http: VendorHttp): HopliteApi => ({
  json: (call, schema) =>
    Effect.gen(function* () {
      const reply = yield* http.json(toolCall(call), McpReply);
      const api = yield* Schema.decodeUnknown(ApiReply)(
        reply.result.content[0]?.text
      ).pipe(Effect.mapError(unexpected));
      if (api.status >= 300) {
        const detail = Schema.decodeUnknownOption(ApiError)(api.body).pipe(
          Option.map(({ error }) => error)
        );
        return yield* statusError(
          "Hoplite",
          api.status,
          api.headers,
          yield* Clock.currentTimeMillis,
          detail
        );
      }
      return yield* Schema.decodeUnknown(schema)(api.body).pipe(
        Effect.mapError(unexpected)
      );
    }).pipe(Effect.withSpan("Hoplite.mcp")),
});
