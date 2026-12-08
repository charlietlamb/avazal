import { asksFirst } from "@avazal/agent-api/asks-first";
import { stateOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import {
  AgentCredentials,
  type VerifiedKey,
} from "@avazal/auth/agents/agent-credentials";
import { AgentRefinement } from "@avazal/auth/agents/agent-refinement";
import { OAuthGrants } from "@avazal/auth/agents/oauth-grants";
import { Membership } from "@avazal/auth/membership/membership";
import { Billing } from "@avazal/billing/ports/billing";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import {
  type AgentScope,
  conceptScope,
  grants,
  isTargetScope,
  type ScopeRule,
} from "@avazal/schema/agents/agent-scopes";
import { ToolInput } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { AccessPending } from "@avazal/schema/errors";
import type { Agent, Member } from "@avazal/schema/principal";
import {
  AgentAuthentication,
  API_KEY_HEADER,
  CLIENT_HEADER,
  KeyRequired,
  OutsideRun,
  RUN_HEADER,
  ScopeRequired,
  ToolNotGranted,
} from "@avazal/schema/public/agent-authentication";
import {
  operationName,
  operationNamed,
  requiredScopes,
} from "@avazal/schema/public/catalog";
import {
  API_KEY_EXAMPLE,
  isApprovalPath,
} from "@avazal/schema/public/endpoints";
import { conceptOf, targetIn } from "@avazal/schema/public/ids";
import { isOAuthAccessToken } from "@avazal/schema/public/oauth";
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
    message: `Send a valid Avazal API key as \`Authorization: Bearer ${API_KEY_EXAMPLE}\` or \`${API_KEY_HEADER}\`. Keys that are revoked, expired or whose member left the organization stop working; create one in Settings → API keys.`,
  });

const outsideRun = () =>
  new OutsideRun({
    message: `The run in ${RUN_HEADER} isn't a live run this key can act for. Use the key minted for the run, or your own key for a run you started.`,
  });

const decodeInput = Schema.decodeUnknown(Schema.parseJson(ToolInput));

const decodeRunId = Schema.decodeUnknown(AgentRunId);

const scopeFor = (
  rule: ScopeRule,
  input: ToolInput
): Option.Option<AgentScope> => {
  if (!isTargetScope(rule)) {
    return Option.fromNullable(rule);
  }
  return Option.orElse(
    Option.map(targetIn(input), (target) =>
      conceptScope(conceptOf(target), rule.access)
    ),
    () =>
      Option.fromNullable(rule.concepts[0]).pipe(
        Option.map((concept) => conceptScope(concept, rule.access))
      )
  );
};

interface RunClaim {
  readonly gone: () => KeyRequired | OutsideRun;
  readonly runId: AgentRunId;
}

const claimedRun = (verified: VerifiedKey, header: Option.Option<string>) =>
  Option.match(verified.runId, {
    onNone: () =>
      Effect.transposeMapOption(header, (named) =>
        decodeRunId(named).pipe(
          Effect.mapBoth({
            onFailure: outsideRun,
            onSuccess: (runId): RunClaim => ({ runId, gone: outsideRun }),
          })
        )
      ),
    onSome: (runId) =>
      Option.exists(header, (named) => named !== runId)
        ? Effect.fail(outsideRun())
        : Effect.succeedSome<RunClaim>({ runId, gone: unauthorized }),
  });

const approvalAccess = (
  verified: VerifiedKey,
  method: string,
  path: string
) => {
  const approval = verified.purpose === "approval";
  if (approval !== (method === "POST" && isApprovalPath(path))) {
    return Effect.fail(
      new ToolNotGranted({
        tool: operationName(path),
        message: approval
          ? "This key only works on structured approval operations."
          : "This operation requires the credential issued to the run for structured approvals.",
      })
    );
  }
  return approval && Option.isNone(verified.runId)
    ? Effect.fail(unauthorized())
    : Effect.succeed(approval);
};

export const AgentAuthenticationLive = Layer.effect(
  AgentAuthentication,
  Effect.gen(function* () {
    const credentials = yield* AgentCredentials;
    const oauth = yield* OAuthGrants;
    const membership = yield* Membership;
    const billing = yield* Billing;
    const refinement = yield* Effect.serviceOption(AgentRefinement);
    const runs = yield* RunStore;
    const gate = yield* RunGate;

    const grantOf = (member: Member, claim: RunClaim) =>
      runs
        .find(member, claim.runId)
        .pipe(
          Effect.map(Option.filter((row) => !isFinal(stateOf(row)))),
          Effect.flatten,
          Effect.mapBoth({ onFailure: claim.gone, onSuccess: grantFor })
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
      const verified = yield* (
        isOAuthAccessToken(secret) ? oauth.verify : credentials.verify
      )(secret).pipe(
        Effect.flatten,
        Effect.catchTag("NoSuchElementException", () => unauthorized())
      );
      const pathname = new URL(request.url, INTERNAL_ORIGIN).pathname;
      const approval = yield* approvalAccess(
        verified,
        request.method,
        pathname
      );
      const member = yield* membership
        .lookup(verified.userId, verified.organizationId)
        .pipe(Effect.flatten, Effect.mapError(unauthorized));
      const claim = yield* claimedRun(
        verified,
        Option.fromNullable(request.headers[RUN_HEADER]?.trim() || undefined)
      );
      const run = yield* Effect.transposeMapOption(claim, (found) =>
        grantOf(member, found)
      );
      if (!(yield* billing.hasAccess({ id: member.organizationId }))) {
        return yield* new AccessPending();
      }
      if (approval) {
        const grant = yield* run.pipe(Effect.mapError(unauthorized));
        const { runId, organizationId, place } = grant;
        return {
          ...member,
          agent: {
            ...verified.agent,
            run: { runId, organizationId, place, tools: [] },
          },
        };
      }
      const refined = yield* refine(member, verified.agent).pipe(
        Effect.flatten,
        Effect.mapError(unauthorized)
      );
      const agent: Agent =
        request.headers[CLIENT_HEADER] === "mcp"
          ? { ...refined, client: "mcp" }
          : refined;
      const input = yield* request.text.pipe(
        Effect.flatMap(decodeInput),
        Effect.orElseSucceed(() => ({}))
      );
      const scope = scopeFor(requiredScopes().get(pathname) ?? null, input);
      if (Option.isSome(scope) && !grants(agent.scopes, scope.value)) {
        return yield* new ScopeRequired({
          scope: scope.value,
          message: `This key is missing the ${scope.value} scope. Create a key with it in Settings → API keys.`,
        });
      }
      if (Option.isNone(run)) {
        const tool = operationName(pathname);
        if (
          Option.exists(operationNamed(tool), (found) =>
            asksFirst(found, input)
          )
        ) {
          return yield* new ToolNotGranted({
            tool,
            message: `${tool} needs a person's approval, so it only runs inside an agent run that asked first.`,
          });
        }
        return { ...member, agent };
      }
      yield* gate.authorize(run.value, {
        tool: operationName(pathname),
        input,
      });
      return { ...member, agent: { ...agent, run: run.value } };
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
