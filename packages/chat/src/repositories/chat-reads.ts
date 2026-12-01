import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import type {
  ActivityPage,
  ActivityTab,
  ConversationDetail,
  MemberProfile,
  MessagePage,
  SidebarPage,
  SidebarScope,
  ThreadPage,
  ThreadRef,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ChatEmoji, Member } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatArrived } from "@avazal/schema/chat/live-events";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, type Option } from "effect";
import type { StoredFile } from "../ports/chat-provider-types";
import { activityRead } from "./activity/activity-read";
import { MemberNames, MemberNamesLive } from "./members/member-names";
import { WorkspaceOrgs, WorkspaceOrgsLive } from "./members/workspace-orgs";
import type { StreamCursor } from "./messages/message-stream";
import { threadsRead } from "./messages/threads-read";
import { directoryRead } from "./reads/directory-read";
import { messagesRead } from "./reads/messages-read";
import { threadPagesRead } from "./reads/thread-pages-read";
import { workspacesRead } from "./reads/workspaces-read";
import { sidebarRead } from "./sidebar/sidebar-read";

export interface ChatReadsShape {
  readonly activity: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    tab: ActivityTab
  ) => Effect.Effect<Option.Option<ActivityPage>>;
  readonly arrived: (
    session: Session,
    conversationId: ConversationId,
    messageIds: readonly ExternalId[]
  ) => Effect.Effect<Option.Option<ChatArrived>>;
  readonly conversation: (
    session: Session,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ConversationDetail>>;
  readonly emoji: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<readonly ChatEmoji[]>>;
  readonly file: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId
  ) => Effect.Effect<Option.Option<StoredFile>>;
  readonly member: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId
  ) => Effect.Effect<Option.Option<MemberProfile>>;
  readonly members: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    query: string,
    limit?: number
  ) => Effect.Effect<Option.Option<readonly Member[]>>;
  readonly messages: (
    session: Session,
    conversationId: ConversationId,
    cursor: StreamCursor
  ) => Effect.Effect<Option.Option<MessagePage>>;
  readonly pages: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    conversationIds: readonly ConversationId[]
  ) => Effect.Effect<readonly MessagePage[]>;
  readonly replies: (
    session: Session,
    conversationId: ConversationId,
    rootId: ExternalId
  ) => Effect.Effect<Option.Option<ThreadPage>>;
  readonly sidebar: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    scope?: SidebarScope
  ) => Effect.Effect<Option.Option<SidebarPage>>;
  readonly threadPages: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    threads: readonly ThreadRef[]
  ) => Effect.Effect<readonly ThreadPage[]>;
  readonly threads: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    limit?: number
  ) => Effect.Effect<Option.Option<ThreadsPage>>;
  readonly workspaces: (
    session: Session
  ) => Effect.Effect<readonly WorkspaceConnection[]>;
}

export class ChatReads extends Context.Tag("@avazal/chat/ChatReads")<
  ChatReads,
  ChatReadsShape
>() {}

export const ChatReadsLive = Layer.effect(
  ChatReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const memberNames = yield* MemberNames;

    return ChatReads.of({
      workspaces: workspacesRead(db, sealed),
      sidebar: sidebarRead(db, sealed, yield* WorkspaceOrgs),
      activity: activityRead(db, sealed),
      threads: threadsRead(db, sealed),
      ...messagesRead(db, sealed),
      ...threadPagesRead(db, sealed),
      ...directoryRead(db, sealed, memberNames),
    });
  })
).pipe(Layer.provide(Layer.merge(MemberNamesLive, WorkspaceOrgsLive)));
