import {
  Cookies,
  HttpApp,
  HttpRouter,
  HttpServerResponse,
} from "@effect/platform";
import { Effect } from "effect";
import { LedgerAuth } from "./auth/ledger-auth";
import {
  AUTH_PATH,
  AUTH_SERVER_METADATA_PATH,
  MCP_PATH,
  PROTECTED_RESOURCE_PATH,
} from "./config";
import { makeDiscovery } from "./routes/discovery";
import { makeMcp } from "./routes/mcp";

export const makeRouter = Effect.gen(function* () {
  const auth = yield* LedgerAuth;
  const discovery = yield* makeDiscovery;
  const mcp = yield* makeMcp;
  const oauth = HttpApp.fromWebHandler(auth.handler).pipe(
    Effect.map(HttpServerResponse.updateCookies(() => Cookies.empty))
  );
  return HttpRouter.empty.pipe(
    HttpRouter.all(`${AUTH_PATH}/oauth2/*`, oauth),
    HttpRouter.get(AUTH_SERVER_METADATA_PATH, discovery.authorizationServer),
    HttpRouter.get(PROTECTED_RESOURCE_PATH, discovery.protectedResource),
    HttpRouter.post(MCP_PATH, mcp),
    HttpRouter.get("/healthz", HttpServerResponse.text("ok"))
  );
});
