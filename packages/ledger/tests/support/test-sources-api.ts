import {
  HttpApiBuilder,
  HttpServer,
  HttpServerRequest,
} from "@effect/platform";
import { Effect, Layer, Schema } from "effect";
import { CallerAuth, Unauthorized } from "../../src/api/caller";
import { DeliveriesLive } from "../../src/api/sources/deliveries-handlers";
import { PublicOrigin } from "../../src/api/sources/public-origin";
import { SourcesApi } from "../../src/api/sources/sources-api";
import { SourcesLive } from "../../src/api/sources/sources-handlers";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { OrganizationId } from "../../src/schema/ids";
import { LedgerScope } from "../../src/schema/oauth-scopes";
import { SourceAdapters } from "../../src/sources/source-adapters";

const CallerHeader = Schema.parseJson(
  Schema.Struct({
    credential: Schema.Literal("key", "run"),
    orgId: OrganizationId,
    principal: Schema.String,
    scopes: Schema.Array(LedgerScope),
  })
);

const HEADER = "x-test-caller";

const CallerAuthTest = Layer.succeed(
  CallerAuth,
  Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    Schema.decodeUnknown(CallerHeader)(request.headers[HEADER]).pipe(
      Effect.mapError(() => new Unauthorized({ hint: "No caller" }))
    )
  )
);

export const TEST_ORIGIN = "https://ledger.test";

export interface TestCaller {
  readonly credential?: "key" | "run";
  readonly org: string;
  readonly principal?: string;
  readonly scopes?: readonly LedgerScope[];
}

export const sourcesApi = Effect.gen(function* () {
  const store = yield* IntakeStore;
  const adapters = yield* SourceAdapters;
  const clock = yield* Effect.clock;
  const { handler } = HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(SourcesApi).pipe(
        Layer.provide(SourcesLive),
        Layer.provide(DeliveriesLive),
        Layer.provide(CallerAuthTest),
        Layer.provide(Layer.succeed(IntakeStore, store)),
        Layer.provide(Layer.succeed(SourceAdapters, adapters)),
        Layer.provide(Layer.succeed(PublicOrigin, TEST_ORIGIN))
      ),
      HttpServer.layerContext,
      Layer.setClock(clock)
    )
  );
  return (operation: string, caller: TestCaller | undefined, body?: object) =>
    Effect.promise(async () => {
      const response = await handler(
        new Request(`http://ledger.test/v1/${operation}`, {
          method: "POST",
          body: JSON.stringify(body ?? {}),
          headers: {
            "content-type": "application/json",
            ...(caller === undefined
              ? {}
              : {
                  [HEADER]: JSON.stringify({
                    credential: caller.credential ?? "key",
                    orgId: caller.org,
                    principal: caller.principal ?? "key_test",
                    scopes: caller.scopes ?? ["ledger:write"],
                  }),
                }),
          },
        })
      );
      return {
        status: response.status,
        body: (await response.json()) as Record<string, unknown>,
      };
    });
});
