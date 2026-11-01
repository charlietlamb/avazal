import { ChatLinks } from "@avazal/chat/chat-links";
import type { FileVariant } from "@avazal/chat/chat-provider";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatSurfaces } from "@avazal/chat-sync/chat-surfaces";
import { HistoryNudge } from "@avazal/chat-sync/history-nudge";
import { ReadRefresh } from "@avazal/chat-sync/read-refresh";
import type { ActivityTab, SidebarScope } from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { messageUrls, withRefs } from "../../refs/with-refs";
import { chatRejected } from "./answered";
import { found } from "./found";

interface WorkspaceQuery {
  readonly urlParams: {
    readonly workspaceId: ChatWorkspaceId;
    readonly scope?: SidebarScope;
  };
}

interface ConversationRequest {
  readonly path: { readonly conversationId: ConversationId };
}

export const chatSidebar = ({ urlParams }: WorkspaceQuery) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const session = yield* CurrentMember;
    const page = yield* found(
      reads.sidebar(session, urlParams.workspaceId, urlParams.scope)
    );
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
      reads.conversation(yield* CurrentMember, path.conversationId)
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
    readonly limit?: number | undefined;
  };
}

export const chatMessages = ({ path, urlParams }: MessagesRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const nudge = yield* HistoryNudge;
    const page = yield* found(
      reads.messages(yield* CurrentMember, path.conversationId, {
        ...(urlParams.before === undefined ? {} : { before: urlParams.before }),
        ...(urlParams.after === undefined ? {} : { after: urlParams.after }),
        ...(urlParams.around === undefined ? {} : { around: urlParams.around }),
        ...(urlParams.limit === undefined ? {} : { limit: urlParams.limit }),
      })
    );
    if (urlParams.after === undefined && urlParams.around === undefined) {
      yield* nudge.afterRead(page);
    }
    return page;
  }).pipe(
    withRefs((page) => messageUrls(page.messages)),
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
      reads.replies(yield* CurrentMember, path.conversationId, path.messageId)
    );
  }).pipe(
    withRefs((page) => messageUrls([page.root, ...page.replies])),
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
      reads.activity(yield* CurrentMember, urlParams.workspaceId, urlParams.tab)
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
      reads.threads(yield* CurrentMember, urlParams.workspaceId)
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
    return yield* found(reads.emoji(yield* CurrentMember, path.workspaceId));
  }).pipe(
    Effect.withSpan("ChatReadApi.emoji"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

interface FileRequest {
  readonly path: {
    readonly fileId: ExternalId;
    readonly workspaceId: ChatWorkspaceId;
  };
  readonly urlParams: {
    readonly download?: "1" | undefined;
    readonly variant: FileVariant;
  };
}

const UNSAFE_FILENAME = /["\\\r\n]/g;
const NON_ASCII = /[^\x20-\x7e]/g;
const FILE_CACHE = "private, max-age=300";
const BYTE_RANGE = /^bytes=\d*-\d*$/;

const byteRange = (header: string | undefined) =>
  header !== undefined && header !== "bytes=-" && BYTE_RANGE.test(header)
    ? header
    : undefined;

const contentDisposition = (disposition: string, filename: string) =>
  `${disposition}; filename="${filename.replace(UNSAFE_FILENAME, "_").replace(NON_ASCII, "_")}"; filename*=UTF-8''${encodeURIComponent(filename).replaceAll("'", "%27")}`;

export const chatFile = ({ path, urlParams }: FileRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const session = yield* CurrentMember;
    const file = Option.getOrNull(
      yield* reads.file(session, path.workspaceId, path.fileId)
    );
    const request = yield* HttpServerRequest.HttpServerRequest;
    const body = yield* (yield* ChatSurfaces)
      .fileBody(
        session,
        path.workspaceId,
        path.fileId,
        urlParams.variant,
        urlParams.variant === "full"
          ? byteRange(request.headers.range)
          : undefined
      )
      .pipe(
        Effect.catchTag("Rejected", (error) =>
          Effect.fail(file === null ? new HttpApiError.NotFound() : error)
        )
      );
    const thumb = urlParams.variant === "thumb";
    return HttpServerResponse.stream(body.bytes, {
      status: body.contentRange === null ? 200 : 206,
      contentType:
        (thumb ? body.contentType : file?.mimeType) ??
        body.contentType ??
        "application/octet-stream",
      headers: {
        "cache-control": FILE_CACHE,
        "content-disposition": contentDisposition(
          urlParams.download === "1" ? "attachment" : "inline",
          file?.name ?? path.fileId
        ),
        "content-security-policy": "sandbox",
        "x-content-type-options": "nosniff",
        ...(thumb ? {} : { "accept-ranges": "bytes" }),
        ...(body.contentRange === null
          ? {}
          : { "content-range": body.contentRange }),
        ...(body.contentLength === null
          ? {}
          : { "content-length": String(body.contentLength) }),
      },
    });
  }).pipe(
    Effect.catchTags({
      WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
      Rejected: (error) => Effect.fail(chatRejected(error)),
    }),
    Effect.withSpan("ChatReadApi.file"),
    Effect.annotateLogs({ workspaceId: path.workspaceId, fileId: path.fileId })
  );

export const chatConversationLink = ({ path }: ConversationRequest) =>
  Effect.gen(function* () {
    const links = yield* ChatLinks;
    return yield* found(
      links.conversation(yield* CurrentMember, path.conversationId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.conversationLink"),
    Effect.annotateLogs({ conversationId: path.conversationId })
  );

export const chatWorkspaceLink = ({ path }: WorkspaceRequest) =>
  Effect.gen(function* () {
    const links = yield* ChatLinks;
    return yield* found(
      links.workspace(yield* CurrentMember, path.workspaceId)
    );
  }).pipe(
    Effect.withSpan("ChatReadApi.workspaceLink"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );
