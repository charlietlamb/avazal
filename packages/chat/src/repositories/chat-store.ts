import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { makeBrandedId } from "@avazal/ids";
import type { ChatFeedEvent } from "@avazal/schema/chat";
import { type ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Runtime } from "effect";
import type { ChatChange, ChatChangeOf } from "../domain/changes";
import {
  type ApplyContext,
  loadAccountsByMember,
  loadConversations,
} from "./apply-context";
import {
  removeConversation,
  setConversationMember,
  setConversationMembers,
  setMembership,
  setReadCursor,
  setThreadState,
  upsertConversation,
} from "./apply-conversations";
import {
  deleteMessage,
  glimpseMessages,
  pinMessage,
  upsertMessages,
} from "./apply-messages";
import { markLiveMessages } from "./apply-messages-live";
import {
  addReaction,
  removeReaction,
  replaceReactions,
} from "./apply-reactions";
import {
  changeEmoji,
  deleteFile,
  revokeWorkspace,
  seePresence,
  setUsergroups,
  upsertFile,
  upsertMember,
  upsertOrg,
} from "./apply-workspace";
import { appendChatEvents } from "./chat-events";
import { MemberNames, MemberNamesLive } from "./member-names";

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

const runStep = (context: ApplyContext, step: Step) => {
  switch (step._tag) {
    case "Messages":
      return upsertMessages(context, step.changes);
    case "Glimpses":
      return glimpseMessages(context, step.changes);
    default:
      return runOne(context, step.change);
  }
};

export interface ApplyOptions {
  readonly live?: boolean;
}

export interface ChatStoreShape {
  readonly apply: (
    workspaceId: ChatWorkspaceId,
    changes: readonly ChatChange[],
    options?: ApplyOptions
  ) => Effect.Effect<void>;
}

export class ChatStore extends Context.Tag("@avazal/chat/ChatStore")<
  ChatStore,
  ChatStoreShape
>() {}

export const ChatStoreLive = Layer.effect(
  ChatStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const memberNames = yield* MemberNames;

    const apply = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[],
      options: ApplyOptions = {}
    ) =>
      Effect.gen(function* () {
        if (changes.length === 0) {
          return;
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const minted = yield* Effect.forEach(
          changes.filter((change) => change._tag === "ConversationUpserted"),
          () => makeBrandedId(ConversationId, "chcv")
        );
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [workspace] = await tx
              .select({ organizationId: chatWorkspace.organizationId })
              .from(chatWorkspace)
              .where(eq(chatWorkspace.id, workspaceId))
              .for("update");
            if (workspace === undefined) {
              return;
            }
            const events: ChatFeedEvent[] = [];
            const context: ApplyContext = {
              tx,
              workspaceId,
              organizationId: workspace.organizationId,
              now,
              run,
              sealed,
              conversations: await loadConversations(tx, workspaceId, changes),
              accountsByMember: await loadAccountsByMember(tx, workspaceId),
              mintConversationId: () => {
                const id = minted.shift();
                if (id === undefined) {
                  throw new Error("ran out of minted conversation ids");
                }
                return id;
              },
              emit: (event) => events.push(event),
            };
            for (const step of planSteps(changes)) {
              await runStep(context, step);
            }
            if (options.live === true) {
              await markLiveMessages(context, changes);
            }
            await appendChatEvents(tx, context, events, now);
          })
        );
        if (changes.some((change) => change._tag === "MemberUpserted")) {
          yield* memberNames.invalidate(workspaceId);
        }
      }).pipe(
        Effect.withSpan("ChatStore.apply"),
        Effect.annotateLogs({ workspaceId, changes: changes.length })
      );

    return ChatStore.of({ apply });
  })
).pipe(Layer.provide(MemberNamesLive));
