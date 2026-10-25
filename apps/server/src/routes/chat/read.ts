import { ChatLinks } from "@avazal/chat/chat-links";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ReadRefresh } from "@avazal/chat-sync/read-refresh";
import type { ActivityTab } from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { CurrentSession } from "@avazal/schema/mail";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { found } from "./found";

interface WorkspaceQuery {
  readonly urlParams: { readonly workspaceId: ChatWorkspaceId };
}

interface ConversationRequest {
  readonly path: { readonly conversationId: ConversationId };
}

export const chatSidebar = ({ urlParams }: WorkspaceQuery) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const session = yield* CurrentSession;
    const page = yield* found(reads.sidebar(session, urlParams.workspaceId));
    yield* Effect.forkDaemon((yield* ReadRefresh).lookUnread(session, page));
    return page;
  }).pipe(
    Effect.withSpan("ChatReadApi.sidebar"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );

export const chatConversation = ({ path }: ConversationRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.conversation(yield* CurrentSession, path.conversationId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.conversation"),
    Effect.annotateLogs({ conversationId: path.conversationId })
  );

interface MessagesRequest extends ConversationRequest {
  readonly urlParams: {
    readonly after?: ExternalId | undefined;
    readonly around?: ExternalId | undefined;
    readonly before?: ExternalId | undefined;
  };
}

export const chatMessages = ({ path, urlParams }: MessagesRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.messages(yield* CurrentSession, path.conversationId, {
        ...(urlParams.before === undefined ? {} : { before: urlParams.before }),
        ...(urlParams.after === undefined ? {} : { after: urlParams.after }),
        ...(urlParams.around === undefined ? {} : { around: urlParams.around }),
      })
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.messages"),
    Effect.annotateLogs({ conversationId: path.conversationId })
  );

interface RepliesRequest {
  readonly path: {
    readonly conversationId: ConversationId;
    readonly messageId: ExternalId;
  };
}

export const chatReplies = ({ path }: RepliesRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.replies(yield* CurrentSession, path.conversationId, path.messageId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.replies"),
    Effect.annotateLogs({
      conversationId: path.conversationId,
      messageId: path.messageId,
    })
  );

interface ActivityRequest {
  readonly urlParams: {
    readonly tab: ActivityTab;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const chatActivity = ({ urlParams }: ActivityRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.activity(
        yield* CurrentSession,
        urlParams.workspaceId,
        urlParams.tab
      )
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.activity"),
    Effect.annotateLogs({
      workspaceId: urlParams.workspaceId,
      tab: urlParams.tab,
    })
  );

export const chatThreads = ({ urlParams }: WorkspaceQuery) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.threads(yield* CurrentSession, urlParams.workspaceId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.threads"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );

interface WorkspaceRequest {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

export const chatEmoji = ({ path }: WorkspaceRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(reads.emoji(yield* CurrentSession, path.workspaceId));
  }).pipe(
    Effect.withSpan("ChatReadApi.emoji"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

interface FileRequest {
  readonly path: {
    readonly fileId: ExternalId;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const chatFile = ({ path }: FileRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    yield* found(
      reads.file(yield* CurrentSession, path.workspaceId, path.fileId)
    );
    yield* Effect.logDebug("chat file has no byte source yet");
    return yield* new HttpApiError.NotFound();
  }).pipe(
    Effect.withSpan("ChatReadApi.file"),
    Effect.annotateLogs({ workspaceId: path.workspaceId, fileId: path.fileId })
  );

export const chatConversationLink = ({ path }: ConversationRequest) =>
  Effect.gen(function* () {
    const links = yield* ChatLinks;
    return yield* found(
      links.conversation(yield* CurrentSession, path.conversationId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.conversationLink"),
    Effect.annotateLogs({ conversationId: path.conversationId })
  );

export const chatWorkspaceLink = ({ path }: WorkspaceRequest) =>
  Effect.gen(function* () {
    const links = yield* ChatLinks;
    return yield* found(
      links.workspace(yield* CurrentSession, path.workspaceId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.workspaceLink"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );
