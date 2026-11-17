import { narrowScopes } from "@avazal/schema/agents/agent-scopes";
import { AgentIdentityId, personaOf } from "@avazal/schema/agents/identity";
import { runPersona } from "@avazal/schema/agents/runs/run-access";
import type { Agent, Member } from "@avazal/schema/principal";
import { Effect, Layer, Option, Schema } from "effect";
import { AuthConfig } from "../config";
import { AgentIdentities, findOwned } from "../repositories/agent-identities";
import { AgentRefinement } from "./agent-refinement";

const decodeIdentityId = Schema.decodeUnknownOption(AgentIdentityId);

export const IdentityRefinementLive = Layer.effect(
  AgentRefinement,
  Effect.gen(function* () {
    const identities = yield* AgentIdentities;
    const { url } = yield* AuthConfig;
    const refine = Effect.fn("IdentityRefinement.refine")(function* (
      member: Member,
      agent: Agent
    ) {
      if (agent.run !== undefined) {
        return Option.some<Agent>({
          ...agent,
          identity: {
            persona: runPersona(agent.run.harness, url),
            reach: {
              _tag: "Channels",
              conversationIds: [agent.run.conversationId],
            },
            audience: "owner",
          },
        });
      }
      if (agent.identityId === undefined) {
        return Option.some(agent);
      }
      const identityId = decodeIdentityId(agent.identityId);
      if (Option.isNone(identityId)) {
        return Option.none<Agent>();
      }
      const found = yield* findOwned(identities, member, identityId.value);
      return Option.flatMap(found, (identity) =>
        Option.map(
          narrowScopes(agent.scopes, identity.permissions),
          (scopes): Agent => ({
            ...agent,
            scopes,
            identity: {
              persona: personaOf(identity, url),
              reach: identity.reach,
              audience: identity.audience,
            },
          })
        )
      );
    });
    return AgentRefinement.of({ refine });
  })
);
