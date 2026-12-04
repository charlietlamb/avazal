import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { LedgerGrants } from "../auth/ledger-grants";
import { LedgerApiConfig, PROTECTED_RESOURCE_PATH } from "../config";

const BEARER = /^Bearer (\S+)$/i;
const METHOD_NOT_FOUND = -32_601;
const PARSE_ERROR = -32_700;

const JsonRpcCall = Schema.Struct({
  id: Schema.optionalWith(Schema.Union(Schema.String, Schema.Number), {
    nullable: true,
  }),
  method: Schema.String,
});

const reply = (id: string | number | undefined, outcome: object) =>
  HttpServerResponse.unsafeJson({ jsonrpc: "2.0", id: id ?? null, ...outcome });

export const makeMcp = Effect.gen(function* () {
  const grants = yield* LedgerGrants;
  const { apiOrigin } = yield* LedgerApiConfig;
  const challenge = HttpServerResponse.empty({
    status: 401,
    headers: {
      "www-authenticate": `Bearer resource_metadata="${apiOrigin}${PROTECTED_RESOURCE_PATH}"`,
    },
  });
  return Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const token = BEARER.exec(request.headers.authorization ?? "")?.[1];
    const grant = token ? yield* grants.verify(token) : Option.none();
    if (Option.isNone(grant)) {
      return challenge;
    }
    const call = yield* HttpServerRequest.schemaBodyJson(JsonRpcCall).pipe(
      Effect.option
    );
    return Option.match(call, {
      onNone: () =>
        reply(undefined, {
          error: { code: PARSE_ERROR, message: "Invalid JSON-RPC request" },
        }),
      onSome: ({ id, method }) =>
        method === "tools/list"
          ? reply(id, { result: { tools: [] } })
          : reply(id, {
              error: { code: METHOD_NOT_FOUND, message: "Method not found" },
            }),
    });
  });
});
