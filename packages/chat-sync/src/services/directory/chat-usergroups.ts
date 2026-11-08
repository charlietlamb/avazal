import { Rejected } from "@avazal/chat/domain/errors";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type { Usergroup } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type {
  UsergroupCommand,
  UsergroupWriteResult,
} from "@avazal/schema/chat/usergroups";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import {
  requireOperation,
  WriteContext,
  type WriteError,
} from "../writes/write-context";

export class ChatUsergroups extends Context.Tag(
  "@avazal/chat-sync/ChatUsergroups"
)<
  ChatUsergroups,
  {
    readonly write: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      command: UsergroupCommand
    ) => Effect.Effect<UsergroupWriteResult, WriteError>;
  }
>() {}

export const ChatUsergroupsLive = Layer.effect(
  ChatUsergroups,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const store = yield* ChatStore;
    return ChatUsergroups.of({
      write: (session, workspaceId, command) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          yield* requireOperation(writer, "usergroups");
          const result = yield* writer.run((chat) =>
            chat.mutateUsergroup
              ? chat.mutateUsergroup(command)
              : Effect.fail(
                  new Rejected({
                    reason: "User group changes are not available here",
                  })
                )
          );
          yield* writer
            .run((chat) => chat.listUsergroups())
            .pipe(
              Effect.flatMap((page) =>
                Effect.gen(function* () {
                  yield* store.apply(workspaceId, page.changes);
                  const group = page.changes
                    .flatMap((change) =>
                      change._tag === "UsergroupsSet" ? change.usergroups : []
                    )
                    .find((entry) => entry.externalId === result.id);
                  const matches = group && matchesUsergroup(group, command);
                  if (!matches) {
                    return yield* new Rejected({
                      reason:
                        "Slack accepted this change, but the current group differs. Refresh before making another change.",
                      outcome: "delivered",
                    });
                  }
                })
              ),
              Effect.mapError((error) =>
                error._tag === "Rejected"
                  ? error
                  : new Rejected({
                      reason:
                        "Saved in Slack. Refresh to see the updated groups.",
                      outcome: "delivered",
                    })
              )
            );
          return result;
        }).pipe(
          Effect.withSpan("ChatUsergroups.write"),
          Effect.annotateLogs({ workspaceId, operation: command._tag })
        ),
    });
  })
);

const matchesUsergroup = (group: Usergroup, command: UsergroupCommand) => {
  switch (command._tag) {
    case "Create":
    case "Update":
      return (
        group.name === command.name &&
        group.handle === command.handle &&
        (group.description ?? "") === command.description
      );
    case "SetMembers":
      return (
        new Set(group.memberIds).size === new Set(command.memberIds).size &&
        command.memberIds.every((id) => group.memberIds.includes(id))
      );
    case "Enable":
      return !group.disabled;
    case "Disable":
      return group.disabled === true;
    default: {
      const unreachable: never = command;
      return unreachable;
    }
  }
};
