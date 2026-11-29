import { AgentCredentials } from "@avazal/auth/agents/agent-credentials";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { botStatus } from "@avazal/schema/agents/identity-posting";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AgentIdentitiesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentIdentities",
  (handlers) =>
    Effect.gen(function* () {
      const identities = yield* AgentIdentities;
      const credentials = yield* AgentCredentials;
      const grants = yield* ChatBotGrants;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, identities.list).pipe(
            Effect.withSpan("AgentIdentitiesApi.list")
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            identities.create(member, payload)
          ).pipe(Effect.withSpan("AgentIdentitiesApi.create"))
        )
        .handle("update", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            identities.update(member, path.identityId, payload)
          ).pipe(
            Effect.withSpan("AgentIdentitiesApi.update"),
            Effect.annotateLogs(path)
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            identities.remove(member, path.identityId)
          ).pipe(
            Effect.withSpan("AgentIdentitiesApi.remove"),
            Effect.annotateLogs(path)
          )
        )
        .handle("bot", () =>
          Effect.flatMap(CurrentMember, (member) =>
            grants.scopesIn(member.organizationId)
          ).pipe(
            Effect.map((found) =>
              found.map(({ workspaceId, scopes }) =>
                botStatus(workspaceId, scopes)
              )
            ),
            Effect.withSpan("AgentIdentitiesApi.bot")
          )
        )
        .handle("createKey", ({ path, payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const identity = yield* identities.get(member, path.identityId);
            return yield* credentials.create(member, payload, {
              identityId: identity.id,
            });
          }).pipe(
            Effect.withSpan("AgentIdentitiesApi.createKey"),
            Effect.annotateLogs(path)
          )
        );
    })
);
