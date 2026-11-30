import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatLinks } from "@avazal/chat/services/chat-links";
import { HistoryNudge } from "@avazal/chat-sync/services/backfill/history-nudge";
import { ReadRefresh } from "@avazal/chat-sync/services/reconcile/read-refresh";
import { ChatFeaturedWorkflows } from "@avazal/chat-sync/services/surfaces/chat-featured-workflows";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  ActivityPage,
  MessagePage,
  PagesResponse,
  SidebarPage,
  ThreadPage,
  ThreadPagesResponse,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { found } from "../../../http/api-errors";
import { eachWithRefs, messageUrls, withRefs } from "../../../refs/with-refs";
import { answered } from "../chat-errors";
import { serveChatFile } from "../files/file-handler";
import { trustedJson } from "../trusted-json";

const messageCursor = (urlParams: {
  readonly after?: ExternalId | undefined;
  readonly around?: ExternalId | undefined;
  readonly before?: ExternalId | undefined;
  readonly limit?: number | undefined;
}) => ({
  ...(urlParams.before === undefined ? {} : { before: urlParams.before }),
  ...(urlParams.after === undefined ? {} : { after: urlParams.after }),
  ...(urlParams.around === undefined ? {} : { around: urlParams.around }),
  ...(urlParams.limit === undefined ? {} : { limit: urlParams.limit }),
});

const PAGE_REFS_CONCURRENCY = 4;

const pageUrls = (page: MessagePage) => messageUrls(page.messages);
const threadUrls = (page: ThreadPage) =>
  messageUrls([page.root, ...page.replies]);
const withPageRefs = withRefs(pageUrls);

const sidebarJson = trustedJson(SidebarPage);
const messagesJson = trustedJson(MessagePage);
const pagesJson = trustedJson(PagesResponse);
const threadPagesJson = trustedJson(ThreadPagesResponse);
const threadJson = trustedJson(ThreadPage);
const activityJson = trustedJson(ActivityPage);
const threadsJson = trustedJson(ThreadsPage);

export const ChatReadApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatRead",
  (handlers) =>
    Effect.gen(function* () {
      const reads = yield* ChatReads;
      const links = yield* ChatLinks;
      const refresh = yield* ReadRefresh;
      const nudge = yield* HistoryNudge;
      const surfaces = yield* ChatSurfaces;
      const featured = yield* ChatFeaturedWorkflows;

      return handlers
        .handle("sidebar", ({ urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const page = yield* found(
              reads.sidebar(member, urlParams.workspaceId, urlParams.scope)
            );
            yield* Effect.forkDaemon(
              Effect.zipRight(
                refresh.confirmMemberships(member, page),
                refresh.lookUnread(member, page)
              )
            );
            return sidebarJson(page);
          }).pipe(
            Effect.withSpan("ChatReadApi.sidebar"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        )
        .handle("conversation", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.conversation(member, path.conversationId))
          ).pipe(
            Effect.withSpan("ChatReadApi.conversation"),
            Effect.annotateLogs({ conversationId: path.conversationId })
          )
        )
        .handle("messages", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const page = yield* found(
              reads.messages(
                yield* CurrentMember,
                path.conversationId,
                messageCursor(urlParams)
              )
            );
            if (
              urlParams.after === undefined &&
              urlParams.around === undefined
            ) {
              yield* nudge.afterRead(page);
            }
            return page;
          }).pipe(
            withPageRefs,
            Effect.map(messagesJson),
            Effect.withSpan("ChatReadApi.messages"),
            Effect.annotateLogs({ conversationId: path.conversationId })
          )
        )
        .handle("pages", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            reads.pages(member, path.workspaceId, payload.conversationIds)
          ).pipe(
            eachWithRefs(pageUrls, PAGE_REFS_CONCURRENCY),
            Effect.map((pages) => pagesJson({ pages })),
            Effect.withSpan("ChatReadApi.pages"),
            Effect.annotateLogs({
              workspaceId: path.workspaceId,
              requested: payload.conversationIds.length,
            })
          )
        )
        .handle("threadPages", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            reads.threadPages(member, path.workspaceId, payload.threads)
          ).pipe(
            eachWithRefs(threadUrls, PAGE_REFS_CONCURRENCY),
            Effect.map((threads) => threadPagesJson({ threads })),
            Effect.withSpan("ChatReadApi.threadPages"),
            Effect.annotateLogs({
              workspaceId: path.workspaceId,
              requested: payload.threads.length,
            })
          )
        )
        .handle("replies", ({ path }) =>
          Effect.gen(function* () {
            const page = yield* found(
              reads.replies(
                yield* CurrentMember,
                path.conversationId,
                path.messageId
              )
            );
            yield* nudge.afterThread(page);
            return page;
          }).pipe(
            withRefs(threadUrls),
            Effect.map(threadJson),
            Effect.withSpan("ChatReadApi.replies"),
            Effect.annotateLogs(path)
          )
        )
        .handle("featuredWorkflows", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            featured.list(member, path.conversationId)
          ).pipe(answered("ChatReadApi.featuredWorkflows"))
        )
        .handle("activity", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.activity(member, urlParams.workspaceId, urlParams.tab))
          ).pipe(
            Effect.map(activityJson),
            Effect.withSpan("ChatReadApi.activity"),
            Effect.annotateLogs(urlParams)
          )
        )
        .handle("threads", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.threads(member, urlParams.workspaceId, urlParams.limit))
          ).pipe(
            Effect.map(threadsJson),
            Effect.withSpan("ChatReadApi.threads"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        )
        .handle("emoji", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.emoji(member, path.workspaceId))
          ).pipe(
            Effect.withSpan("ChatReadApi.emoji"),
            Effect.annotateLogs(path)
          )
        )
        .handle("file", serveChatFile(reads, surfaces))
        .handle("conversationLink", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(links.conversation(member, path.conversationId, urlParams))
          ).pipe(
            Effect.withSpan("ChatReadApi.conversationLink"),
            Effect.annotateLogs(path)
          )
        )
        .handle("workspaceLink", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(links.workspace(member, path.workspaceId))
          ).pipe(
            Effect.withSpan("ChatReadApi.workspaceLink"),
            Effect.annotateLogs(path)
          )
        );
    })
);
