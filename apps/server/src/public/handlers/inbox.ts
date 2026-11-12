import { AgentInbox } from "@avazal/chat/services/agent-inbox";
import { IdentityNotFound } from "@avazal/schema/agents/identity-api";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Duration, Effect } from "effect";

export const PublicInboxLive = HttpApiBuilder.group(
  PublicApi,
  "inbox",
  (handlers) =>
    handlers.handle("next", ({ payload }) =>
      Effect.gen(function* () {
        const member = yield* CurrentMember;
        const inbox = yield* AgentInbox;
        const agent = member.agent;
        if (
          agent?.persona === undefined ||
          agent.reach === undefined ||
          agent.audience === undefined
        ) {
          return yield* new IdentityNotFound({
            message:
              "This key acts for no identity. Create one in Settings → Agents → Identities.",
          });
        }
        return yield* inbox
          .next(
            member,
            { ...agent.persona, reach: agent.reach, audience: agent.audience },
            payload.cursor,
            Duration.seconds(payload.waitSeconds ?? 0)
          )
          .pipe(Effect.scoped);
      })
    )
);
