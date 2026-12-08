import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type { ImportChatEmoji } from "@avazal/schema/chat/api/workspaces";
import type { Workspace } from "@avazal/schema/chat/chat";
import {
  hasMessageEmoji,
  isExternalSlackEmoji,
} from "@avazal/schema/chat/messages/external-emoji";
import { CurrentMember } from "@avazal/schema/principal";
import { STANDARD_GLYPHS } from "@avazal/search/text/emoji";
import { Effect } from "effect";
import { conflict, found, notFound } from "../../http/api-errors";

export const importChatEmoji = (workspace: Workspace, input: ImportChatEmoji) =>
  Effect.gen(function* () {
    const { conversationId, messageId, name, url } = input;
    if (
      workspace.provider !== "slack" ||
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
