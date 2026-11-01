import { Database } from "@avazal/db/client";
import type { ChatLink } from "@avazal/schema/chat-api";
import {
  ChatProviderId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { type ChatLinkTarget, ChatProviders } from "../ports/chat-provider";
import { capabilitiesOf, type WorkspaceRow } from "../repositories/rows";
import { viewerIn, viewerOf } from "../repositories/viewer";

const toExternalId = Schema.decodeSync(ExternalId);
const toProviderId = Schema.decodeUnknownSync(ChatProviderId);

export interface ChatLinksShape {
  readonly conversation: (
    session: Session,
    conversationId: ConversationId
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

export const webLink = (
  providers: typeof ChatProviders.Service,
  row: Pick<WorkspaceRow, "externalId" | "provider">,
  target: Omit<ChatLinkTarget, "workspaceExternalId">
): Effect.Effect<Option.Option<string>> =>
  capabilitiesOf(row).linkOut === null
    ? Effect.succeed(Option.none())
    : providers.forProvider(toProviderId(row.provider)).pipe(
        Effect.map((provider) =>
          Option.some(
            provider.linkOut({
              ...target,
              workspaceExternalId: toExternalId(row.externalId),
            }).webUrl
          )
        ),
        Effect.orElse(() => Effect.succeed(Option.none()))
      );

export const ChatLinksLive = Layer.effect(
  ChatLinks,
  Effect.gen(function* () {
    const db = yield* Database;
    const providers = yield* ChatProviders;

    const none = Effect.succeed(Option.none<ChatLink>());
    const linkFor = (
      row: WorkspaceRow,
      target: Omit<ChatLinkTarget, "workspaceExternalId">
    ) =>
      webLink(providers, row, target).pipe(
        Effect.map(Option.map((url) => ({ url })))
      );

    const conversation = (session: Session, conversationId: ConversationId) =>
      Effect.promise(() => viewerOf(db, session, conversationId)).pipe(
        Effect.flatMap((viewer) =>
          viewer === undefined
            ? none
            : linkFor(viewer.workspace, {
                conversationId: toExternalId(viewer.conversation.externalId),
              })
        ),
        Effect.withSpan("ChatLinks.conversation")
      );

    const workspace = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.promise(() => viewerIn(db, session, workspaceId)).pipe(
        Effect.flatMap((viewer) =>
          viewer === undefined ? none : linkFor(viewer.workspace, {})
        ),
        Effect.withSpan("ChatLinks.workspace")
      );

    return ChatLinks.of({ conversation, workspace });
  })
);
