import { OPENAPI_PATH } from "@avazal/ledger/api/operation";
import { Door } from "@avazal/ledger/intake/door";
import { DOOR_PATH, doorRoute } from "@avazal/ledger/intake/door-route";
import { SlackDoor } from "@avazal/ledger/sources/slack/door/slack-door";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import {
  Cookies,
  HttpApp,
  HttpRouter,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { LedgerAuth } from "./auth/ledger-auth";
import { LedgerGrants } from "./auth/ledger-grants";
import {
  AUTH_PATH,
  AUTH_SERVER_METADATA_PATH,
  MCP_PATH,
  PROTECTED_RESOURCE_PATH,
} from "./config";
import { makeApi, openApiDocument } from "./routes/api";
import { makeDiscovery } from "./routes/discovery";
import { makeDeepHealth } from "./routes/health";
import { makeMcp } from "./routes/mcp";
import { slackRoutes } from "./routes/slack";

const withoutCookies = Effect.map(
  HttpServerResponse.updateCookies(() => Cookies.empty)
);

export const makeRouter = Effect.gen(function* () {
  const auth = yield* LedgerAuth;
  const discovery = yield* makeDiscovery;
  const api = yield* makeApi;
  const mcp = yield* makeMcp(api);
  const deepHealth = yield* makeDeepHealth;
  const door = Effect.provideService(doorRoute, Door, yield* Door);
  const grants = yield* LedgerGrants;
  const slack = Option.match(
    Option.all({
      slackDoor: yield* Effect.serviceOption(SlackDoor),
      oauth: yield* Effect.serviceOption(SlackOAuth),
    }),
    {
      onNone: () => HttpRouter.empty,
      onSome: ({ slackDoor, oauth }) =>
        slackRoutes.pipe(
          HttpRouter.provideService(SlackDoor, slackDoor),
          HttpRouter.provideService(SlackOAuth, oauth),
          HttpRouter.provideService(LedgerGrants, grants)
        ),
    }
  );
  return slack.pipe(
    HttpRouter.all(
      `${AUTH_PATH}/oauth2/*`,
      withoutCookies(HttpApp.fromWebHandler(auth.handler))
    ),
    HttpRouter.get(AUTH_SERVER_METADATA_PATH, discovery.authorizationServer),
    HttpRouter.get(PROTECTED_RESOURCE_PATH, discovery.protectedResource),
    HttpRouter.post(MCP_PATH, mcp),
    HttpRouter.get(OPENAPI_PATH, openApiDocument),
    HttpRouter.all("/v1/*", withoutCookies(api)),
    HttpRouter.post(DOOR_PATH, door),
    HttpRouter.get("/healthz", HttpServerResponse.text("ok")),
    HttpRouter.get("/healthz/deep", deepHealth)
  );
});
