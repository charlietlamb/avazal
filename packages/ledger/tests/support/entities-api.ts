import { expect } from "bun:test";
import type { Keyring } from "@avazal/crypto/keys/keyring";
import type { Cipher } from "@avazal/crypto/sealing/cipher";
import {
  HttpApi,
  HttpApiBuilder,
  HttpServer,
  HttpServerRequest,
} from "@effect/platform";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { CallerShape, type Credential } from "../../src/api/caller";
import { EntitiesApi } from "../../src/api/groups/entities-api";
import { EntitiesLive } from "../../src/api/handlers/entities-handlers";
import { LedgerAuthentication } from "../../src/api/ledger-authentication";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import type { LedgerDatabase } from "../../src/db/ledger-database";
import { KeyRequired } from "../../src/schema/api-errors";
import { type EntityQuery, EntityView } from "../../src/schema/entities-get";
import { live, type note } from "./notes";
import { append, seedSource } from "./test-store";

class EntitiesOnly extends HttpApi.make("ledger").add(EntitiesApi) {}

const callerHeader = Schema.decodeUnknown(Schema.parseJson(CallerShape));
const authentication = Layer.succeed(
  LedgerAuthentication,
  Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    callerHeader(request.headers["x-test-caller"]).pipe(
      Effect.mapError(() => new KeyRequired({ hint: "No caller" }))
    )
  )
);

export const entitiesApi = Effect.gen(function* () {
  const services = yield* Effect.context<LedgerDatabase | Cipher | Keyring>();
  const { handler } = yield* Effect.acquireRelease(
    Effect.sync(() =>
      HttpApiBuilder.toWebHandler(
        Layer.mergeAll(
          HttpApiBuilder.api(EntitiesOnly).pipe(
            Layer.provide(EntitiesLive),
            Layer.provide(InboxStoreLive),
            Layer.provide(Layer.succeedContext(services)),
            Layer.provide(
              Layer.setConfigProvider(
                ConfigProvider.fromMap(
                  new Map([["LEDGER_CURSOR_KEY", "test-cursor-key"]])
                )
              )
            ),
            Layer.provide(authentication)
          ),
          HttpServer.layerContext
        )
      )
    ),
    ({ dispose }) => Effect.promise(dispose)
  );
  return (
    orgId: string,
    ref: (typeof EntityQuery.Encoded)["ref"],
    {
      format,
      credential = "key",
      person = "per_key_test",
    }: {
      format?: (typeof EntityQuery.Encoded)["format"];
      credential?: Credential;
      person?: string;
    } = {}
  ) =>
    Effect.promise(async () => {
      const response = await handler(
        new Request("http://ledger.test/v1/entities.get", {
          method: "POST",
          body: JSON.stringify({ ref, format }),
          headers: {
            "content-type": "application/json",
            "x-test-caller": JSON.stringify({
              orgId,
              credential,
              principal: "key_test",
              person,
              role: "member",
              scopes: ["ledger:read"],
            }),
          },
        })
      );
      const body: unknown = await response.json();
      return { status: response.status, body };
    });
});

const decodeView = Schema.decodeUnknownSync(Schema.encodedSchema(EntityView), {
  onExcessProperty: "error",
});
export const opened = (result: { status: number; body: unknown }) => {
  expect(result.status).toBe(200);
  return decodeView(result.body);
};
export const notFound = expect.objectContaining({
  status: 404,
  body: expect.objectContaining({ _tag: "EntityNotFound" }),
});

export const SOURCE = "src_entity_read";
export const SECONDARY = "src_entity_secondary";

export const write = (
  org: string,
  source: string,
  item: ReturnType<typeof note>
) =>
  Effect.gen(function* () {
    yield* seedSource(org, source);
    const [result] = yield* append(org, live(source, [item]));
    if (result?._tag === "created") {
      return { kind: "event" as const, id: result.event.id };
    }
    return yield* Effect.die(
      new Error("Expected the fixture to append an event")
    );
  });
