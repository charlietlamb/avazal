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
        const acting = member.agent?.identity;
        if (acting === undefined) {
          return yield* new IdentityNotFound({
            message:
              "This key acts for no identity. Create one in Settings → Agents → Identities.",
          });
        }
        return yield* inbox
          .next(
            member,
            acting,
            payload.cursor,
            Duration.seconds(payload.waitSeconds ?? 0)
          )
          .pipe(Effect.scoped);
      })
    )
);
