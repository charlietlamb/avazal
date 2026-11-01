import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatSidebarStore } from "@avazal/chat/chat-sidebar-store";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import {
  applySidebarEdit,
  type SidebarEdit,
} from "@avazal/schema/chat-sidebar-edits";
import type {
  SidebarSection,
  SidebarSectionId,
} from "@avazal/schema/chat-sidebar-sections";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { WriteContext, type WriteError, WriteNotFound } from "./write-context";

export class ChatSidebarEdits extends Context.Tag(
  "@avazal/chat-sync/ChatSidebarEdits"
)<
  ChatSidebarEdits,
  {
    readonly edit: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      edit: SidebarEdit
    ) => Effect.Effect<readonly SidebarSection[], WriteError>;
  }
>() {}

const sectionOf = (edit: SidebarEdit): SidebarSectionId | null => {
  switch (edit._tag) {
    case "Create":
      return null;
    case "Place":
      return edit.target === "stars" || edit.target === "home"
        ? null
        : edit.target;
    default:
      return edit.sectionId;
  }
};

const conversationOf = (edit: SidebarEdit): ConversationId | null =>
  edit._tag === "Create" || edit._tag === "Place" ? edit.conversationId : null;

export const ChatSidebarEditsLive = Layer.effect(
  ChatSidebarEdits,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const lookups = yield* ChatLookups;
    const store = yield* ChatSidebarStore;

    const ownConversation = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId | null
    ) =>
      conversationId === null
        ? Effect.void
        : lookups
            .conversationViewer(session, conversationId)
            .pipe(
              Effect.flatMap((viewer) =>
                Option.exists(
                  viewer,
                  (found) => found.workspace.id === workspaceId
                )
                  ? Effect.void
                  : Effect.fail(new WriteNotFound())
              )
            );

    const edit = Effect.fn("ChatSidebarEdits.edit")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId,
      change: SidebarEdit
    ) {
      const writer = yield* context.inWorkspace(session, workspaceId);
      yield* ownConversation(session, workspaceId, conversationOf(change));
      const accountId = writer.viewer.accountId;
      const current = yield* store.sections(accountId);
      const target = sectionOf(change);
      if (target !== null && !current.some((entry) => entry.id === target)) {
        return yield* new WriteNotFound();
      }
      return yield* store.saveSections(
        {
          accountId,
          organizationId: writer.viewer.workspace.organizationId,
          workspaceId: writer.workspaceId,
        },
        applySidebarEdit(current, change)
      );
    });

    return ChatSidebarEdits.of({ edit });
  })
);
