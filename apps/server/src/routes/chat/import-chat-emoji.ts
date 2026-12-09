import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ProviderAccess } from "@avazal/chat-sync/services/connections/provider-access";
import type {
  ImportChatEmoji,
  WorkspaceConnection,
} from "@avazal/schema/chat/api/workspaces";
import {
  hasMessageEmoji,
  isExternalSlackEmoji,
} from "@avazal/schema/chat/messages/external-emoji";
import { CurrentMember } from "@avazal/schema/principal";
import { STANDARD_GLYPHS } from "@avazal/search/text/emoji";
import { Effect, Option } from "effect";
import { conflict, found, notFound } from "../../http/api-errors";

export const importChatEmoji = (
  { workspace, account }: WorkspaceConnection,
  input: ImportChatEmoji
) =>
  Effect.gen(function* () {
    const { conversationId, messageId, name, url } = input;
    if (
      workspace.provider !== "slack" ||
      account.status !== "active" ||
      STANDARD_GLYPHS.has(name) ||
      !isExternalSlackEmoji(workspace.externalId, name, url)
    ) {
      return yield* notFound();
    }

    const member = yield* CurrentMember;
    const reads = yield* ChatReads;
    const store = yield* ChatStore;
    const { conversation } = yield* found(
      reads.conversation(member, conversationId)
    );
    if (conversation.workspaceId !== workspace.id) {
      return yield* notFound();
    }
    const { messages } = yield* found(
      reads.arrived(member, conversationId, [messageId])
    );
    if (!messages.some((message) => hasMessageEmoji(message, name, url))) {
      return yield* notFound();
    }
    const access = yield* ProviderAccess;
    const observed = yield* access
      .asAccount(
        workspace,
        account.id,
        (session) =>
          session.hasObservedEmoji?.(
            conversation.externalId,
            messageId,
            name,
            url
          ) ?? Effect.succeed(false)
      )
      .pipe(Effect.catchAll(() => Effect.succeed(Option.none())));
    if (!Option.getOrElse(observed, () => false)) {
      return yield* notFound();
    }

    const catalog = () => found(reads.emoji(member, workspace.id));
    const existing = (yield* catalog()).find((entry) => entry.name === name);
    if (existing !== undefined) {
      return existing.url === url ? undefined : yield* conflict();
    }
    yield* found(
      store.apply(
        workspace.id,
        [
          {
            _tag: "EmojiChanged",
            added: [{ name, url, aliasFor: null }],
            removed: [],
            preserveExisting: true,
          },
        ],
        { organizationId: member.organizationId }
      )
    );
    const saved = (yield* catalog()).find((entry) => entry.name === name);
    if (saved?.url !== url) {
      return yield* conflict();
    }
  }).pipe(Effect.withSpan("ChatWorkspacesApi.importEmoji"));
