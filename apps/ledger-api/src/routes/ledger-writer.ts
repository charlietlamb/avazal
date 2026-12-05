import { refusal } from "@avazal/ledger/intake/door-route";
import { HttpServerRequest, type HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";
import {
  isAdminRole,
  type LedgerGrant,
  LedgerGrants,
} from "../auth/ledger-grants";

const BEARER = /^Bearer (\S+)$/i;
const WRITE_SCOPE = "ledger:write";

export const asWriter = <E, R>(
  use: (
    grant: LedgerGrant
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) =>
  Effect.gen(function* () {
    const grants = yield* LedgerGrants;
    const request = yield* HttpServerRequest.HttpServerRequest;
    const token = BEARER.exec(request.headers.authorization ?? "")?.[1];
    const grant = token ? yield* grants.verify(token) : Option.none();
    if (Option.isNone(grant)) {
      return refusal(401, { error: "unauthorized" });
    }
    if (!grant.value.scopes.includes(WRITE_SCOPE)) {
      return refusal(403, { error: "forbidden", hint: `Needs ${WRITE_SCOPE}` });
    }
    return yield* use(grant.value);
  });

export const asAdmin = <E, R>(
  use: (
    grant: LedgerGrant
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) =>
  asWriter((grant) =>
    isAdminRole(grant.role)
      ? use(grant)
      : Effect.succeed(
          refusal(403, { error: "forbidden", hint: "Needs an org admin" })
        )
  );
