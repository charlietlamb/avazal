import {
  HttpApi,
  HttpApiBuilder,
  HttpRouter,
  HttpServer,
  HttpServerRequest,
} from "@effect/platform";
import { Effect, Layer, Schema } from "effect";
import { Credential } from "../../src/api/caller";
import { operationName, operationNamed } from "../../src/api/catalog";
import { Directory } from "../../src/api/directory";
import { LedgerAuthentication } from "../../src/api/ledger-authentication";
import { DeliveriesLive } from "../../src/api/sources/deliveries-handlers";
import { PublicOrigin } from "../../src/api/sources/public-origin";
import {
  DeliveriesApi,
  SourcesApi,
  TargetsApi,
} from "../../src/api/sources/sources-api";
import { SourcesLive } from "../../src/api/sources/sources-handlers";
import { TargetsLive } from "../../src/api/sources/targets-handlers";
import { IntakeStore } from "../../src/intake/store/intake-store";
import {
  KeyRequired,
  PersonRequired,
  ScopeRequired,
} from "../../src/schema/api-errors";
import { OrganizationId } from "../../src/schema/ids";
import { LedgerScope } from "../../src/schema/oauth-scopes";
import { personOf } from "../../src/schema/person-of";
import { Role } from "../../src/schema/settings";
import { SourceAdapters } from "../../src/sources/source-adapters";
import { SourceConnectorsTest } from "./test-source-connectors";

class SourcesOnly extends HttpApi.make("ledger")
  .add(SourcesApi)
  .add(TargetsApi)
  .add(DeliveriesApi) {}

const CallerHeader = Schema.parseJson(
  Schema.Struct({
    credential: Credential,
    orgId: OrganizationId,
    principal: Schema.String,
    role: Role,
    scopes: Schema.Array(LedgerScope),
  })
);

const HEADER = "x-test-caller";

const AuthenticationTest = Layer.succeed(
  LedgerAuthentication,
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const { route } = yield* HttpRouter.RouteContext;
    const caller = yield* Schema.decodeUnknown(CallerHeader)(
      request.headers[HEADER]
    ).pipe(Effect.mapError(() => new KeyRequired({ hint: "No caller" })));
    const { scope, personOnly } = yield* Effect.orDie(
      operationNamed(operationName(route.path))
    );
    if (personOnly && caller.credential !== "session") {
      return yield* new PersonRequired({ hint: "Sign in" });
    }
    if (scope !== null && !caller.scopes.includes(scope)) {
      return yield* new ScopeRequired({ scope, hint: `Needs ${scope}` });
    }
    return { ...caller, person: personOf(caller.principal) };
  })
);

export const TEST_ORIGIN = "https://ledger.test";

export const MEMBER_USER_ID = "user_ada";
export const MEMBER_IMAGE = "https://avatars.test/ada.png";

const DirectoryTest = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () =>
      Effect.succeed({
        items: [
          {
            personId: personOf(MEMBER_USER_ID),
            name: "Ada Lovelace",
            email: "ada@example.test",
            role: "admin" as const,
            image: MEMBER_IMAGE,
          },
        ],
      }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

export interface TestCaller {
  readonly credential?: Credential;
  readonly org: string;
  readonly principal?: string;
  readonly role?: Role;
  readonly scopes?: readonly LedgerScope[];
}

export const sourcesApi = Effect.gen(function* () {
  const store = yield* IntakeStore;
  const adapters = yield* SourceAdapters;
  const clock = yield* Effect.clock;
  const { handler } = HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(SourcesOnly).pipe(
        Layer.provide(SourcesLive),
        Layer.provide(DeliveriesLive),
        Layer.provide(TargetsLive),
        Layer.provide(SourceConnectorsTest),
        Layer.provide(AuthenticationTest),
        Layer.provide(Layer.succeed(IntakeStore, store)),
        Layer.provide(Layer.succeed(SourceAdapters, adapters)),
        Layer.provide(Layer.succeed(PublicOrigin, TEST_ORIGIN)),
        Layer.provide(DirectoryTest)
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
                    role: caller.role ?? "admin",
                    scopes: caller.scopes ?? ["ledger:read", "ledger:write"],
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
