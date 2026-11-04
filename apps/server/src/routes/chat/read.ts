import { ChatLinks } from "@avazal/chat/chat-links";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatFeaturedWorkflows } from "@avazal/chat-sync/chat-featured-workflows";
import { ChatSurfaces } from "@avazal/chat-sync/chat-surfaces";
import { HistoryNudge } from "@avazal/chat-sync/history-nudge";
import { ReadRefresh } from "@avazal/chat-sync/read-refresh";
import { AvazalApi } from "@avazal/schema/avazal-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { found } from "../../http/api-errors";
import { messageUrls, withRefs } from "../../refs/with-refs";
import { answered, chatRejected } from "./chat-errors";
import {
  fileOptions,
  fileResponse,
  fileTag,
  notModified,
} from "./file-response";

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
            return page;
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
            withRefs((page) => messageUrls(page.messages)),
            Effect.withSpan("ChatReadApi.messages"),
            Effect.annotateLogs({ conversationId: path.conversationId })
          )
        )
        .handle("replies", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.replies(member, path.conversationId, path.messageId))
          ).pipe(
            withRefs((page) => messageUrls([page.root, ...page.replies])),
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
            Effect.withSpan("ChatReadApi.activity"),
            Effect.annotateLogs(urlParams)
          )
        )
        .handle("threads", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(reads.threads(member, urlParams.workspaceId))
          ).pipe(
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
        .handle("file", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const request = yield* HttpServerRequest.HttpServerRequest;
            const stored = Option.getOrNull(
              yield* reads.file(member, path.workspaceId, path.fileId)
            );
            const tag = fileTag(path.fileId, urlParams.variant);
            if (stored !== null && request.headers["if-none-match"] === tag) {
              return notModified(tag);
            }
            const body = yield* surfaces
              .fileBody(
                member,
                path.workspaceId,
                path.fileId,
                urlParams.variant,
                fileOptions(urlParams.variant, request.headers.range, stored)
              )
              .pipe(Effect.either);
            const meta = stored?.file ?? null;
            if (body._tag === "Right") {
              return fileResponse({
                body: body.right,
                download: urlParams.download === "1",
                fileId: path.fileId,
                meta,
                variant: urlParams.variant,
              });
            }
            return yield* body.left._tag === "Rejected" && meta === null
              ? Effect.fail(new HttpApiError.NotFound())
              : Effect.fail(body.left);
          }).pipe(
            Effect.catchTags({
              WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
              Rejected: (error) => Effect.fail(chatRejected(error)),
            }),
            Effect.withSpan("ChatReadApi.file"),
            Effect.annotateLogs(path)
          )
        )
        .handle("conversationLink", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(links.conversation(member, path.conversationId))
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
