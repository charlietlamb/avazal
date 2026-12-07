import { githubWebhookSecret } from "@avazal/config/github-app";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { makeDeliveryGuard } from "@avazal/ledger/intake/delivery-guard";
import { doorRefusals } from "@avazal/ledger/intake/door-route";
import { makeGithubDoor } from "@avazal/ledger/sources/github/install/github-door";
import { HttpRouter, HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";
import { Callers } from "../auth/callers";
import { LedgerAuth } from "../auth/ledger-auth";
import { githubBrowserRoutes, githubSetupConfig } from "./github-setup";

export const makeGithubRoutes = Effect.gen(function* () {
  const callers = yield* Callers;
  const auth = yield* LedgerAuth;
  const db = yield* LedgerDatabase;
  const config = Option.all({
    setup: yield* githubSetupConfig,
    secret: yield* githubWebhookSecret,
  });
  if (Option.isNone(config)) {
    return HttpRouter.empty;
  }
  const receive = yield* makeGithubDoor(config.value.secret);
  const guard = yield* makeDeliveryGuard;
  return githubBrowserRoutes(config.value.setup, auth).pipe(
    HttpRouter.provideService(LedgerDatabase, db),
    HttpRouter.provideService(Callers, callers),
    HttpRouter.post(
      "/github/events",
      Effect.flatMap(guard.read, receive).pipe(
        Effect.as(HttpServerResponse.empty({ status: 202 })),
        Effect.catchTags(doorRefusals)
      )
    )
  );
});
