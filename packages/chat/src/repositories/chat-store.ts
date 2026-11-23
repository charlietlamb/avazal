import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Runtime } from "effect";
import type { ChatChange, ChatChangeOf } from "../domain/changes";
import {
  type ApplyContext,
  loadAccountsByMember,
  loadConversations,
} from "./apply/apply-context";
import {
  removeConversation,
  setConversationMember,
  setConversationMembers,
  setMembership,
  setMuted,
  setReadCursor,
  setThreadState,
  upsertConversation,
} from "./apply/apply-conversations";
import { deleteMessage, pinMessage } from "./apply/apply-message-lifecycle";
import { glimpseMessages, upsertMessages } from "./apply/apply-messages";
import { markLiveMessages } from "./apply/apply-messages-live";
import {
  addReaction,
  removeReaction,
  replaceReactions,
} from "./apply/apply-reactions";
import {
  changeEmoji,
  deleteFile,
  revokeWorkspace,
  seePresence,
  setUsergroups,
  upsertFile,
  upsertMember,
  upsertOrg,
} from "./apply/apply-workspace";
import { appendChatEvents } from "./chat-events";
import { MemberNames, MemberNamesLive } from "./members/member-names";
import { WorkspaceOrgs, WorkspaceOrgsLive } from "./members/workspace-orgs";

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

const planSteps = (changes: readonly ChatChange[]): readonly Step[] => {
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
    const workspaceOrgs = yield* WorkspaceOrgs;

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
        const members = changes.flatMap((change) =>
          change._tag === "MemberUpserted" ? [change.member] : []
        );
        const orgs = changes.flatMap((change) =>
          change._tag === "OrgUpserted" ? [change.org] : []
        );
        const announced = [
          ...memberNames.announce(
            workspaceId,
            members.map((member) => member.externalId)
          ),
          ...workspaceOrgs.announce(
            workspaceId,
            orgs.map((org) => org.externalId)
          ),
        ];
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [workspace] = await tx
              .select({ organizationId: chatWorkspace.organizationId })
              .from(chatWorkspace)
              .where(eq(chatWorkspace.id, workspaceId))
              .for("no key update");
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
              emit: (event) => events.push(event),
            };
            for (const step of planSteps(changes)) {
              await runStep(context, step);
            }
            if (options.live === true) {
              await markLiveMessages(context, changes);
            }
            await appendChatEvents(tx, context, events, now);
            for (const notice of announced) {
              await tx.execute(notice);
            }
          })
        );
        yield* memberNames.patch(
          workspaceId,
          members.flatMap(({ deleted, displayName, externalId, name }) =>
            deleted ? [] : [{ displayName, externalId, name }]
          ),
          members.flatMap((member) =>
            member.deleted ? [member.externalId] : []
          )
        );
        yield* workspaceOrgs.patch(workspaceId, orgs);
      }).pipe(
        Effect.withSpan("ChatStore.apply"),
        Effect.annotateLogs({ workspaceId, changes: changes.length })
      );

    return ChatStore.of({ apply });
  })
).pipe(Layer.provide(Layer.merge(MemberNamesLive, WorkspaceOrgsLive)));
