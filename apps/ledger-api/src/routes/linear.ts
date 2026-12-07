import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { sealing } from "@avazal/ledger/identity/match/store/sealed-contact";
import { makeDeliveryGuard } from "@avazal/ledger/intake/delivery-guard";
import { doorRefusals } from "@avazal/ledger/intake/door-route";
import { makeLinearDoor } from "@avazal/ledger/sources/linear/install/linear-door";
import { HttpRouter, HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";
import { Callers } from "../auth/callers";
import { LedgerAuth } from "../auth/ledger-auth";
import { ledgerLinearConfig } from "../auth/linear-provider";
import { linearBrowserRoutes } from "./linear-setup";

export const makeLinearRoutes = Effect.gen(function* () {
  const config = yield* ledgerLinearConfig;
  if (Option.isNone(config)) {
    return HttpRouter.empty;
  }
  const receive = yield* makeLinearDoor(config.value.webhookSecret);
  const guard = yield* makeDeliveryGuard;
  return linearBrowserRoutes(
    config.value,
    yield* LedgerAuth,
    yield* sealing
  ).pipe(
    HttpRouter.provideService(LedgerDatabase, yield* LedgerDatabase),
    HttpRouter.provideService(Callers, yield* Callers),
    HttpRouter.post(
      "/linear/events",
      Effect.flatMap(guard.read, receive).pipe(
        Effect.as(HttpServerResponse.empty({ status: 202 })),
        Effect.catchTags(doorRefusals)
      )
    )
  );
});
