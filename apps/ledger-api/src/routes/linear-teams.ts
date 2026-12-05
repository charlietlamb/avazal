import type { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import {
  chooseLinearTeam,
  linearTeams,
} from "@avazal/ledger/sources/linear/install/linear-teams";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { asAdmin, asWriter } from "./ledger-writer";

const LINEAR_TEAMS_LIST_PATH = "/v1/sources.linear.teams.list";
const LINEAR_TEAMS_SET_PATH = "/v1/sources.linear.teams.set";

export const LinearOrganizationId = Schema.String.pipe(
  Schema.pattern(/^[0-9a-f-]{36}$/)
);

const ListBody = Schema.Struct({ organizationId: LinearOrganizationId });
const SetBody = Schema.Struct({
  organizationId: LinearOrganizationId,
  team: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(64)),
  selected: Schema.Boolean,
});

const notFound = refusal(404, { error: "not_found" });

const refusals = Effect.catchTags({
  ParseError: badRequest,
  RequestError: doorRefusals.RequestError,
  StoreUnavailable: doorRefusals.StoreUnavailable,
});

export const linearTeamRoutes = (db: typeof LedgerDatabase.Service) => {
  const list = asWriter((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_required" });
      }
      const { organizationId } =
        yield* HttpServerRequest.schemaBodyJson(ListBody);
      const teams = yield* linearTeams(db, caller.orgId, organizationId);
      return Option.match(teams, {
        onNone: () => notFound,
        onSome: (items) =>
          HttpServerResponse.unsafeJson(
            {
              items: items.map((team) => ({
                id: team.team_id,
                key: team.key,
                name: team.name,
                issueCount: team.issue_count,
                selected: team.recording,
              })),
            },
            { headers: { "cache-control": "no-store" } }
          ),
      });
    }).pipe(refusals)
  );

  const set = asAdmin((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_admin_required" });
      }
      const choice = yield* HttpServerRequest.schemaBodyJson(SetBody);
      const chosen = yield* chooseLinearTeam(
        db,
        { orgId: caller.orgId, userId: caller.principal },
        choice
      );
      return chosen ? HttpServerResponse.empty({ status: 204 }) : notFound;
    }).pipe(refusals)
  );

  return HttpRouter.empty.pipe(
    HttpRouter.post(LINEAR_TEAMS_LIST_PATH, list),
    HttpRouter.post(LINEAR_TEAMS_SET_PATH, set)
  );
};
