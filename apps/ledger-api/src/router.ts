import { OPENAPI_PATH } from "@avazal/ledger/api/operation";
import { Door } from "@avazal/ledger/intake/door";
import { DOOR_PATH, doorRoute } from "@avazal/ledger/intake/door-route";
import { SlackDoor } from "@avazal/ledger/sources/slack/door/slack-door";
import { SlackOAuth } from "@avazal/ledger/sources/slack/install/slack-oauth";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import { SlackActors } from "@avazal/ledger/sources/slack/targets/choice";
import { SlackTargets } from "@avazal/ledger/sources/slack/targets/slack-targets";
import {
  Cookies,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { RouteNotFound } from "@effect/platform/HttpServerError";
import { Effect, Option } from "effect";
import { Callers } from "./auth/callers";
import { LedgerAuth } from "./auth/ledger-auth";
import {
  AUTH_PATH,
  AUTH_SERVER_METADATA_PATH,
  LedgerApiConfig,
  MCP_PATH,
} from "./config";
import { makeApi, makeOpenApiDocument } from "./routes/api";
import { makeDiscovery } from "./routes/discovery";
import { makeGithubRoutes } from "./routes/github";
import { makeDeepHealth } from "./routes/health";
import { makeLinearRoutes } from "./routes/linear";
import { makeMcp } from "./routes/mcp";
import { fromRoutedWebHandler } from "./routes/routed-web-handler";
import { slackRoutes } from "./routes/slack";

const EXACT_PATHS = {
  caseSensitive: true,
  ignoreTrailingSlash: false,
  ignoreDuplicateSlashes: false,
};

const ESCAPE = /%([0-9a-f]{2})/gi;
const UNRESERVED = /^[\w.~-]$/;

const isCanonical = (url: string) => {
  const path = url.split("?")[0];
  return !(
    path.includes(";") ||
    [...path.matchAll(ESCAPE)].some(([, hex]) =>
      UNRESERVED.test(String.fromCharCode(Number.parseInt(hex, 16)))
    )
  );
};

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
  const callers = yield* Callers;
  const slack = Option.match(
    Option.all({
      slackDoor: yield* Effect.serviceOption(SlackDoor),
      oauth: yield* Effect.serviceOption(SlackOAuth),
      app: yield* Effect.serviceOption(SlackApp),
      targets: yield* Effect.serviceOption(SlackTargets),
      actors: yield* Effect.serviceOption(SlackActors),
    }),
    {
      onNone: () => HttpRouter.empty,
      onSome: ({ slackDoor, oauth, app, targets, actors }) =>
        slackRoutes.pipe(
          HttpRouter.provideService(SlackDoor, slackDoor),
          HttpRouter.provideService(SlackOAuth, oauth),
          HttpRouter.provideService(SlackApp, app),
          HttpRouter.provideService(SlackTargets, targets),
          HttpRouter.provideService(SlackActors, actors),
          HttpRouter.provideService(Callers, callers)
        ),
    }
  );
  const github = yield* makeGithubRoutes;
  const linear = yield* makeLinearRoutes;
  const { mount, resourceMetadataPath } = yield* LedgerApiConfig;
  const root = slack.pipe(
    HttpRouter.concat(github),
    HttpRouter.concat(linear),
    HttpRouter.all(
      `${AUTH_PATH}/oauth2/*`,
      withoutCookies(fromRoutedWebHandler(auth.handler))
    ),
    HttpRouter.get(AUTH_SERVER_METADATA_PATH, discovery.authorizationServer),
    HttpRouter.get(OPENAPI_PATH, yield* makeOpenApiDocument),
    HttpRouter.all("/v1/*", withoutCookies(api)),
    HttpRouter.post(DOOR_PATH, door),
    HttpRouter.get("/healthz", HttpServerResponse.text("ok")),
    HttpRouter.get("/healthz/deep", deepHealth)
  );
  const router = root.pipe(
    HttpRouter.get(resourceMetadataPath, discovery.protectedResource),
    HttpRouter.mount(mount, root.pipe(HttpRouter.post(MCP_PATH, mcp)))
  );
  return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    isCanonical(request.url)
      ? HttpRouter.withRouterConfig(router, EXACT_PATHS)
      : Effect.fail(new RouteNotFound({ request }))
  );
});
