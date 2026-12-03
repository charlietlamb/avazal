import type { ChatChange, ChatChangeOf } from "../../domain/changes";
import type { ApplyContext } from "./apply-context";
import {
  removeConversation,
  setConversationMember,
  setConversationMembers,
  setMembership,
  setMuted,
  setReadCursor,
  setThreadState,
  upsertConversation,
} from "./apply-conversations";
import { deleteMessage, pinMessage } from "./apply-message-lifecycle";
import { glimpseMessages, upsertMessages } from "./apply-messages";
import { seePresence } from "./apply-presence";
import {
  addReaction,
  removeReaction,
  replaceReactions,
} from "./apply-reactions";
import {
  changeEmoji,
  deleteFile,
  revokeWorkspace,
  setUsergroups,
  upsertFile,
  upsertMember,
  upsertOrg,
} from "./apply-workspace";

type Handler<Tag extends ChatChange["_tag"]> = (
  context: ApplyContext,
  change: ChatChangeOf<Tag>
) => Promise<void>;

const handlers: { readonly [Tag in ChatChange["_tag"]]: Handler<Tag> } = {
  MessageUpserted: (context, change) => upsertMessages(context, [change]),
  MessageGlimpsed: (context, change) => glimpseMessages(context, [change]),
  MessageDeleted: deleteMessage,
  MessagePinned: pinMessage,
  ReactionAdded: addReaction,
  ReactionRemoved: removeReaction,
  ReactionsReplaced: replaceReactions,
  ConversationUpserted: upsertConversation,
  ConversationRemoved: removeConversation,
  ConversationMembersSet: setConversationMembers,
  ConversationMemberSet: setConversationMember,
  MembershipSet: setMembership,
  MutedSet: setMuted,
  ReadCursorSet: setReadCursor,
  ThreadStateSet: setThreadState,
  MemberUpserted: upsertMember,
  OrgUpserted: upsertOrg,
  EmojiChanged: changeEmoji,
  FileUpserted: upsertFile,
  FileDeleted: deleteFile,
  PresenceSeen: seePresence,
  UsergroupsSet: setUsergroups,
  WorkspaceRevoked: revokeWorkspace,
};

const runOne = (context: ApplyContext, change: ChatChange) =>
  (handlers[change._tag] as Handler<ChatChange["_tag"]>)(
    context,
    change as never
  );

type Step =
  | {
      readonly _tag: "Messages";
      readonly changes: ChatChangeOf<"MessageUpserted">[];
    }
  | {
      readonly _tag: "Glimpses";
      readonly changes: ChatChangeOf<"MessageGlimpsed">[];
    }
  | { readonly _tag: "One"; readonly change: ChatChange };

export const planSteps = (changes: readonly ChatChange[]): readonly Step[] => {
  const steps: Step[] = [];
  for (const change of changes) {
    const last = steps.at(-1);
    if (change._tag === "MessageUpserted") {
      if (last?._tag === "Messages") {
        last.changes.push(change);
      } else {
        steps.push({ _tag: "Messages", changes: [change] });
      }
    } else if (change._tag === "MessageGlimpsed") {
      if (last?._tag === "Glimpses") {
        last.changes.push(change);
      } else {
        steps.push({ _tag: "Glimpses", changes: [change] });
      }
    } else {
      steps.push({ _tag: "One", change });
    }
  }
  return steps;
};

export const runStep = (context: ApplyContext, step: Step) => {
  switch (step._tag) {
    case "Messages":
      return upsertMessages(context, step.changes);
    case "Glimpses":
      return glimpseMessages(context, step.changes);
    default:
      return runOne(context, step.change);
  }
};
