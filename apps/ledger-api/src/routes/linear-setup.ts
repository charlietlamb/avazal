import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { saveRoster } from "@avazal/ledger/identity/match/store/roster";
import type { Sealing } from "@avazal/ledger/identity/match/store/sealed-contact";
import {
  bindLinear,
  type LinearInstallActor,
} from "@avazal/ledger/sources/linear/install/linear-connections";
import { assertLinearIdentity } from "@avazal/ledger/sources/linear/install/linear-identity";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { type Context, Effect, Option, Redacted, Schema } from "effect";
import { Callers } from "../auth/callers";
import type { LedgerAuth } from "../auth/ledger-auth";
import { linearMembers } from "../auth/linear-members";
import {
  LEDGER_LINEAR_CALLBACK_PATH,
  LEDGER_LINEAR_CONNECT_PATH,
  LEDGER_LINEAR_PROVIDER_ID,
  LEDGER_LINEAR_SETUP_PATH,
  type LedgerLinearConfig,
  linearViewer,
} from "../auth/linear-provider";
import { providerLink } from "../auth/provider-link";
import { AUTH_PATH } from "../config";

const Setup = Schema.Struct({ error: Schema.optional(Schema.String) });
const Callback = Schema.Struct({
  state: Schema.String.pipe(Schema.maxLength(256)),
  code: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
  error: Schema.optional(Schema.String),
});
const navigationHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};
const redirect = (location: string) =>
  HttpServerResponse.redirect(location, { headers: navigationHeaders });
const requestHeaders = Effect.map(
  HttpServerRequest.HttpServerRequest,
  (request) => new Headers(request.headers)
);

const actor = Effect.gen(function* () {
  const callers = yield* Callers;
  const caller = yield* callers.navigation(yield* requestHeaders);
  if (caller.credential !== "session" || caller.role === "member") {
    return Option.none();
  }
  return Option.some<LinearInstallActor>({
    orgId: caller.orgId,
    userId: caller.principal,
  });
});

export const linearBrowserRoutes = (
  { siteOrigin, apiOrigin }: LedgerLinearConfig,
  auth: typeof LedgerAuth.Service,
  sealed: Context.Context<Sealing>
) => {
  const link = providerLink(auth, LEDGER_LINEAR_PROVIDER_ID);
  const setupUrl = new URL(LEDGER_LINEAR_SETUP_PATH, siteOrigin).href;
  const finish = (result: string) =>
    redirect(new URL(`/sources?linear=${result}`, siteOrigin).href);
  const failed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.tapErrorCause((cause) =>
        Effect.logWarning("ledger linear setup failed", cause)
      ),
      Effect.catchAll(() => Effect.succeed(finish("failed")))
    );
  const returnsToSetup = (location: string | null | undefined) =>
    Boolean(location && URL.canParse(location)) &&
    new URL(location ?? "").href.split("?")[0] === setupUrl;

  const bind = (user: LinearInstallActor) =>
    Effect.gen(function* () {
      const token = yield* link.token(yield* requestHeaders);
      const { viewer, organization, teams } = yield* linearViewer(
        Redacted.value(token),
        apiOrigin
      );
      const db = yield* LedgerDatabase;
      const result = yield* bindLinear(db, user, {
        ...organization,
        teams: teams.nodes,
      });
      if (result !== "connected") {
        return finish(result);
      }
      yield* assertLinearIdentity(db, user.orgId, {
        linearUserId: viewer.id,
        userId: user.userId,
      }).pipe(
        Effect.catchAll((cause) =>
          Effect.logWarning("ledger linear identity failed", cause)
        )
      );
      yield* linearMembers(Redacted.value(token), apiOrigin).pipe(
        Effect.flatMap((roster) =>
          saveRoster(db, user.orgId, "linear", roster)
        ),
        Effect.provide(sealed),
        Effect.catchAllCause((cause) =>
          Effect.logWarning("ledger linear members failed", cause)
        )
      );
      return redirect(
        new URL(
          `/sources?${new URLSearchParams({ linear: "connected", organization: organization.id })}`,
          siteOrigin
        ).href
      );
    }).pipe(Effect.ensuring(Effect.ignore(link.forget(user.userId))));

  const setup = Effect.gen(function* () {
    const { error } = yield* HttpServerRequest.schemaSearchParams(Setup);
    const user = yield* actor;
    if (Option.isNone(user)) {
      return finish("failed");
    }
    if (error) {
      yield* Effect.ignore(link.forget(user.value.userId));
      return finish(error === "access_denied" ? "cancelled" : "failed");
    }
    return yield* bind(user.value);
  }).pipe(failed);

  const callback = Effect.gen(function* () {
    const input = yield* HttpServerRequest.schemaSearchParams(Callback);
    const [user, pending] = yield* Effect.all([
      actor,
      link.pending(input.state),
    ]);
    if (
      Option.isNone(user) ||
      Option.isNone(pending) ||
      pending.value.userId !== user.value.userId ||
      !returnsToSetup(pending.value.returnTo)
    ) {
      return finish("failed");
    }
    if (input.error || !input.code) {
      return finish(input.error === "access_denied" ? "cancelled" : "failed");
    }
    const response = yield* link.complete(
      { state: input.state, code: input.code },
      yield* requestHeaders
    );
    return returnsToSetup(response.headers.get("location"))
      ? HttpServerResponse.setHeaders(
          HttpServerResponse.fromWeb(response),
          navigationHeaders
        )
      : finish("failed");
  }).pipe(failed);

  const connect = Effect.gen(function* () {
    const user = yield* actor;
    if (Option.isNone(user)) {
      return finish("failed");
    }
    return HttpServerResponse.setHeaders(
      HttpServerResponse.fromWeb(
        yield* link.authorize(
          user.value.userId,
          yield* requestHeaders,
          setupUrl
        )
      ),
      navigationHeaders
    );
  }).pipe(failed);

  return HttpRouter.empty.pipe(
    HttpRouter.get(LEDGER_LINEAR_CONNECT_PATH, connect),
    HttpRouter.get(LEDGER_LINEAR_SETUP_PATH, setup),
    HttpRouter.get(`${AUTH_PATH}${LEDGER_LINEAR_CALLBACK_PATH}`, callback)
  );
};
