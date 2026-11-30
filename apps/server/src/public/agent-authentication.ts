import { type RunRow, stateOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AgentCredentials } from "@avazal/auth/agents/agent-credentials";
import { AgentRefinement } from "@avazal/auth/agents/agent-refinement";
import { Membership } from "@avazal/auth/membership/membership";
import { Billing } from "@avazal/billing/ports/billing";
import { grants } from "@avazal/schema/agents/agent-scopes";
import { isFinal, ToolInput } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { AccessPending } from "@avazal/schema/errors";
import type { Agent, Member } from "@avazal/schema/principal";
import {
  AgentAuthentication,
  API_KEY_HEADER,
  KeyRequired,
  OutsideRun,
  RUN_HEADER,
  ScopeRequired,
} from "@avazal/schema/public/agent-authentication";
import { operationName, requiredScopes } from "@avazal/schema/public/catalog";
import { HttpServerRequest } from "@effect/platform";
import { Effect, Layer, Option, Schema } from "effect";
import { INTERNAL_ORIGIN } from "./internal-api";
import { grantFor, RunGate } from "./run-gate";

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

const outsideRun = () =>
  new OutsideRun({
    message: `The run in ${RUN_HEADER} isn't an active run of this key's member, so nothing can be done for it.`,
  });

const decodeRunId = Schema.decodeUnknownOption(AgentRunId);

const decodeInput = Schema.decodeUnknown(Schema.parseJson(ToolInput));

export const AgentAuthenticationLive = Layer.effect(
  AgentAuthentication,
  Effect.gen(function* () {
    const credentials = yield* AgentCredentials;
    const membership = yield* Membership;
    const billing = yield* Billing;
    const refinement = yield* Effect.serviceOption(AgentRefinement);
    const runs = yield* RunStore;
    const gate = yield* RunGate;

    const grantOf = (member: Member, header: string) =>
      Option.match(decodeRunId(header), {
        onNone: () => Effect.succeed(Option.none<RunRow>()),
        onSome: (runId) => runs.find(member, runId),
      }).pipe(
        Effect.map(Option.filter((row) => !isFinal(stateOf(row)))),
        Effect.flatten,
        Effect.mapBoth({ onFailure: outsideRun, onSuccess: grantFor })
      );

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
      const scope = requiredScopes().get(pathname) ?? null;
      if (scope !== null && !grants(agent.scopes, scope)) {
        return yield* new ScopeRequired({
          scope,
          message: `This key is missing the ${scope} scope. Create a key with it in Settings → API keys.`,
        });
      }
      const runId = Option.fromNullable(
        request.headers[RUN_HEADER]?.trim() || undefined
      );
      if (Option.isNone(runId)) {
        return { ...member, agent };
      }
      const run = yield* grantOf(member, runId.value);
      const input = yield* request.text.pipe(
        Effect.flatMap(decodeInput),
        Effect.orElseSucceed(() => ({}))
      );
      yield* gate.authorize(run, { tool: operationName(pathname), input });
      return { ...member, agent: { ...agent, run } };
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
