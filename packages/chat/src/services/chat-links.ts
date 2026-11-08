import { Database } from "@avazal/db/client";
import type {
  ChatLink,
  ConversationLinkQuery,
} from "@avazal/schema/chat/api/read";
import {
  type ChatWorkspaceId,
  type ConversationId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import type {
  ProviderLink,
  ProviderTarget,
} from "@avazal/schema/providers/link";
import { Context, Effect, Layer, Option } from "effect";
import { ChatProviders } from "../ports/chat-provider";
import { capabilitiesOf, type WorkspaceRow } from "../repositories/db/rows";
import { viewerIn, viewerOf } from "../repositories/db/viewer";

export interface ChatLinksShape {
  readonly conversation: (
    session: Session,
    conversationId: ConversationId,
    focus: ConversationLinkQuery
  ) => Effect.Effect<Option.Option<ChatLink>>;
  readonly workspace: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<ChatLink>>;
}

export class ChatLinks extends Context.Tag("@avazal/chat/ChatLinks")<
  ChatLinks,
  ChatLinksShape
>() {}

const providerLink = (
  providers: typeof ChatProviders.Service,
  row: Pick<WorkspaceRow, "externalId" | "provider">,
  target: ProviderTarget
): Effect.Effect<Option.Option<ProviderLink>> =>
  capabilitiesOf(row).linkOut === null
    ? Effect.succeed(Option.none())
    : providers.forProvider(row.provider).pipe(
        Effect.map((provider) =>
          Option.some(provider.linkOut(toExternalId(row.externalId), target))
        ),
        Effect.orElse(() => Effect.succeed(Option.none()))
      );

export const webLink = (
  providers: typeof ChatProviders.Service,
  row: Pick<WorkspaceRow, "externalId" | "provider">,
  target: ProviderTarget
): Effect.Effect<Option.Option<string>> =>
  providerLink(providers, row, target).pipe(
    Effect.map(Option.map((link) => link.webUrl))
  );

const conversationTarget = (
  conversationId: string,
  focus: ConversationLinkQuery
): ProviderTarget =>
  focus.message === undefined
    ? { _tag: "Conversation", conversationId }
    : {
        _tag: "Message",
        conversationId,
        messageId: focus.message,
        threadId: focus.thread ?? null,
      };

export const ChatLinksLive = Layer.effect(
  ChatLinks,
  Effect.gen(function* () {
    const db = yield* Database;
    const providers = yield* ChatProviders;

    const none = Effect.succeed(Option.none<ChatLink>());
    const linkFor = (row: WorkspaceRow, target: ProviderTarget) =>
      providerLink(providers, row, target).pipe(
        Effect.map(
          Option.map((link) => ({ url: link.webUrl, appUrl: link.appUrl }))
        )
      );

    const conversation: ChatLinksShape["conversation"] = (
      session,
      conversationId,
      focus
    ) =>
      Effect.promise(() => viewerOf(db, session, conversationId)).pipe(
        Effect.flatMap((viewer) =>
          viewer === undefined
            ? none
            : linkFor(
                viewer.workspace,
                conversationTarget(viewer.conversation.externalId, focus)
              )
        ),
        Effect.withSpan("ChatLinks.conversation")
      );

    const workspace: ChatLinksShape["workspace"] = (session, workspaceId) =>
      Effect.promise(() => viewerIn(db, session, workspaceId)).pipe(
        Effect.flatMap((viewer) =>
          viewer === undefined
            ? none
            : linkFor(viewer.workspace, { _tag: "Workspace" })
        ),
        Effect.withSpan("ChatLinks.workspace")
      );

    return ChatLinks.of({ conversation, workspace });
  })
);
