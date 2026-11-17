import { AgentCredentials } from "@avazal/auth/agents/agent-credentials";
import { AgentRefinement } from "@avazal/auth/agents/agent-refinement";
import { Membership } from "@avazal/auth/membership/membership";
import { Billing } from "@avazal/billing/ports/billing";
import { grants } from "@avazal/schema/agents/agent-scopes";
import { RUN_KEY_PATHS } from "@avazal/schema/agents/runs/run-access";
import { AccessPending } from "@avazal/schema/errors";
import type { Agent, Member } from "@avazal/schema/principal";
import {
  AgentAuthentication,
  API_KEY_HEADER,
  KeyRequired,
  ScopeRequired,
} from "@avazal/schema/public/agent-authentication";
import { REQUIRED_SCOPES } from "@avazal/schema/public/catalog";
import { HttpServerRequest } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { INTERNAL_ORIGIN } from "./internal-api";

const BEARER = /^Bearer\s+(.+)$/i;

const credentialOf = (headers: Readonly<Record<string, string | undefined>>) =>
  Option.orElse(
    Option.fromNullable(headers[API_KEY_HEADER]?.trim() || undefined),
    () =>
      Option.fromNullable(BEARER.exec(headers.authorization ?? "")?.[1]?.trim())
  );

const unauthorized = () =>
  new KeyRequired({
    message:
      "Send a valid Avazal API key as `Authorization: Bearer avz_…` or `x-api-key`. Keys that are revoked, expired or whose member left the organization stop working; create one in Settings → API keys.",
  });

export const AgentAuthenticationLive = Layer.effect(
  AgentAuthentication,
  Effect.gen(function* () {
    const credentials = yield* AgentCredentials;
    const membership = yield* Membership;
    const billing = yield* Billing;
    const refinement = yield* Effect.serviceOption(AgentRefinement);

    const refine = (member: Member, agent: Agent) =>
      Option.match(refinement, {
        onNone: () => Effect.succeed(Option.some(agent)),
        onSome: (hook) => hook.refine(member, agent),
      });

    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const secret = yield* credentialOf(request.headers).pipe(
        Effect.mapError(unauthorized)
      );
      const verified = yield* credentials
        .verify(secret)
        .pipe(Effect.flatten, Effect.mapError(unauthorized));
      const member = yield* membership
        .lookup(verified.userId, verified.organizationId)
        .pipe(Effect.flatten, Effect.mapError(unauthorized));
      const agent = yield* refine(member, verified.agent).pipe(
        Effect.flatten,
        Effect.mapError(unauthorized)
      );
      if (!(yield* billing.hasAccess({ id: member.organizationId }))) {
        return yield* new AccessPending();
      }
      const pathname = new URL(request.url, INTERNAL_ORIGIN).pathname;
      const scope = REQUIRED_SCOPES.get(pathname) ?? null;
      if (scope !== null && !grants(agent.scopes, scope)) {
        return yield* new ScopeRequired({
          scope,
          message: `This key is missing the ${scope} scope. Create a key with it in Settings → API keys.`,
        });
      }
      if (agent.run !== undefined && !RUN_KEY_PATHS.has(pathname)) {
        return yield* new ScopeRequired({
          scope: scope ?? "chat:read",
          message:
            "This key belongs to an agent run and only reads and replies in the Slack thread the run started from.",
        });
      }
      return { ...member, agent };
    }).pipe(
      Effect.tapError((error) =>
        Effect.logInfo("agent request rejected").pipe(
          Effect.annotateLogs({ reason: error._tag })
        )
      ),
      Effect.withSpan("AgentAuthentication")
    );
  })
);
