import type { RoutableIdentity, Route } from "@avazal/schema/agents/route";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Option } from "effect";
import { type RoutedMessage, routeOf } from "../domain/agents/route-of";
import { ChatBotGrants } from "../repositories/accounts/chat-bot-grants";
import {
  AgentThreads,
  WHOLE_CONVERSATION,
} from "../repositories/agents/agent-threads";
import { IdentityDirectory } from "../repositories/agents/identity-directory";

export interface RouteInput {
  readonly botUserId: ExternalId | null;
  readonly conversation: {
    readonly dmMemberId: ExternalId | null;
    readonly id: ConversationId;
    readonly kind: string;
  };
  readonly identities: readonly RoutableIdentity[];
  readonly message: RoutedMessage;
  readonly organizationId: string;
}

export const isBotDm = (input: Omit<RouteInput, "identities" | "message">) =>
  input.botUserId !== null &&
  input.conversation.kind === "dm" &&
  input.conversation.dmMemberId === input.botUserId;

export const makeIdentityRoutes = Effect.gen(function* () {
  const threads = yield* AgentThreads;
  const grants = yield* ChatBotGrants;
  const directory = yield* IdentityDirectory;

  const ownerOf = (input: RouteInput, rootId: string | null) =>
    rootId === null
      ? Effect.succeed(null)
      : Effect.map(
          threads.ownerOf({
            organizationId: input.organizationId,
            conversationId: input.conversation.id,
            rootId,
          }),
          Option.getOrNull
        );

  const route = (input: RouteInput): Effect.Effect<Route> =>
    Effect.gen(function* () {
      const direct = isBotDm(input);
      const { thread } = input.message;
      const threadOwner = yield* ownerOf(
        input,
        thread === null || thread.rootId === input.message.id
          ? null
          : thread.rootId
      );
      const dmChoice = yield* ownerOf(
        input,
        direct ? WHOLE_CONVERSATION : null
      );
      return routeOf(input.message, input.identities, {
        botUserId: input.botUserId,
        direct,
        threadOwner,
        dmChoice,
      });
    });

  const botUserOf = (workspaceId: string) =>
    Effect.map(grants.botOf(workspaceId), (bot) =>
      Option.isSome(bot) ? bot.value.botUserId : null
    );

  return { route, botUserOf, identities: directory.routable, threads };
});
