import { insideRun } from "@avazal/schema/agents/runs/run-access";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

const outsideRun = HttpServerResponse.unsafeJson(
  {
    _tag: "ScopeRequired",
    scope: "chat:read",
    message:
      "This key belongs to an agent run and only reaches the Slack thread the run started from.",
  },
  { status: 403 }
);

/* A run's key reads and replies only in the thread its run started from; every other key passes through. */
export const withinRun = <A, E, R>(
  conversationId: ConversationId,
  threadRootId: string | undefined,
  effect: Effect.Effect<A, E, R>
): Effect.Effect<
  A | HttpServerResponse.HttpServerResponse,
  E,
  R | CurrentMember
> =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    if (!insideRun(member.agent?.run, conversationId, threadRootId)) {
      return outsideRun;
    }
    return yield* effect;
  });
