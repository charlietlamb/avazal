import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { sealing } from "@avazal/ledger/identity/match/store/sealed-contact";
import { makeDeliveryGuard } from "@avazal/ledger/intake/delivery-guard";
import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import {
  disconnectLinear,
  makeLinearConnections,
} from "@avazal/ledger/sources/linear/install/linear-connections";
import { makeLinearDoor } from "@avazal/ledger/sources/linear/install/linear-door";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { Callers } from "../auth/callers";
import { LedgerAuth } from "../auth/ledger-auth";
import { ledgerLinearConfig } from "../auth/linear-provider";
import { asAdmin, asWriter } from "./ledger-writer";
import { linearBrowserRoutes } from "./linear-setup";
import { LinearOrganizationId, linearTeamRoutes } from "./linear-teams";

export const makeLinearRoutes = Effect.gen(function* () {
  const callers = yield* Callers;
  const auth = yield* LedgerAuth;
  const db = yield* LedgerDatabase;
  const config = yield* ledgerLinearConfig;
  const linearConnections = yield* makeLinearConnections;

  const status = asWriter((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_required" });
      }
      const rows = yield* linearConnections(db, caller.orgId);
      return HttpServerResponse.unsafeJson(
        {
          configured: Option.isSome(config),
          connections: rows.map((row) => ({
            organizationId: row.organization_id,
            name: row.name,
            urlKey: row.url_key,
            status: row.status,
            lastEvent: row.lastEvent,
          })),
        },
        { headers: { "cache-control": "no-store" } }
      );
    }).pipe(Effect.catchTag("StoreUnavailable", doorRefusals.StoreUnavailable))
  );

  const disconnect = asAdmin((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_admin_required" });
      }
      const { organizationId } = yield* HttpServerRequest.schemaBodyJson(
        Schema.Struct({ organizationId: LinearOrganizationId })
      );
      return (yield* disconnectLinear(db, caller.orgId, organizationId))
        ? HttpServerResponse.empty({ status: 204 })
        : refusal(404, { error: "not_found" });
    }).pipe(
      Effect.catchTags({
        ParseError: badRequest,
        RequestError: doorRefusals.RequestError,
        StoreUnavailable: doorRefusals.StoreUnavailable,
      })
    )
  );

  const ports = HttpRouter.empty.pipe(
    HttpRouter.post("/v1/linear/status", status),
    HttpRouter.post("/v1/linear/disconnect", disconnect),
    HttpRouter.concat(linearTeamRoutes(db))
  );
  if (Option.isNone(config)) {
    return ports.pipe(HttpRouter.provideService(Callers, callers));
  }
  const receive = yield* makeLinearDoor(config.value.webhookSecret);
  const guard = yield* makeDeliveryGuard;
  return linearBrowserRoutes(config.value, auth, yield* sealing).pipe(
    HttpRouter.provideService(LedgerDatabase, db),
    HttpRouter.concat(ports),
    HttpRouter.provideService(Callers, callers),
    HttpRouter.post(
      "/linear/events",
      Effect.flatMap(guard.read, receive).pipe(
        Effect.as(HttpServerResponse.empty({ status: 202 })),
        Effect.catchTags(doorRefusals)
      )
    )
  );
});
