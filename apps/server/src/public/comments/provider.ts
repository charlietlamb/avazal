import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Unsupported } from "@avazal/schema/public/errors";
import type { PublicComment } from "@avazal/schema/public/comments";
import type { CurrentMember } from "@avazal/schema/principal";
import type { InvalidCursor, Page, PageRequest } from "@avazal/schema/public/page";
import type { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import type { InternalApi } from "../internal-api";
import { paginateCursor, paginateFrom } from "../page";
import { targetOf } from "../target";
import type { Failure } from "../tasks/model";
import { taskOf } from "../tasks/provider";
import { call } from "../tasks/relay";
import { commentOf, commentsOf, threadOf } from "./shape";

type Needs = CurrentMember | InternalApi;

export interface CommentInput {
  readonly anchor?: string | undefined;
  readonly content: RichText;
  readonly thread?: string | undefined;
}

/* Reads and writes the comments of one object, whatever holds them. */
export interface CommentSource {
  readonly create: (
    input: CommentInput
  ) => Effect.Effect<PublicComment, Failure, Needs>;
  readonly list: (
    request: PageRequest,
    thread: string | undefined
  ) => Effect.Effect<
    Page<PublicComment> | HttpServerResponse.HttpServerResponse,
    Failure | InvalidCursor,
    Needs
  >;
}

const notThreaded = (what: string) =>
  new Unsupported({
    message: `${what} has no comment threads. thread and anchor are for Slack canvases.`,
  });

const forTask = (id: string) =>
  Effect.map(taskOf(id), ({ provider, handle }): CommentSource => ({
    list: (request, thread) =>
      thread === undefined
        ? paginateCursor("comments.list", request, (api, cursor) =>
            Effect.map(handle.comments(api, cursor), (page) => ({
              items: commentsOf(page, provider.source),
              nextCursor: page.hasMore ? page.nextCursor : null,
            }))
          )
        : Effect.fail(notThreaded("A task")),
    create: ({ content, anchor, thread }) =>
      anchor !== undefined || thread !== undefined
        ? Effect.fail(notThreaded("A task"))
        : Effect.map(handle.comment(content), (message) =>
            commentOf(message, [], provider.source)
          ),
  }));

interface Canvas {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
}

const canvasOfDocument = (id: string) =>
  Effect.gen(function* () {
    const document = yield* call((api) =>
      api.documents.read({ path: { id: id as never } })
    );
    const { source } = document;
    if (source === null || source.provider !== "slack" || source.workspaceId === undefined) {
      return yield* new Unsupported({
        message: `${id} isn't a Slack canvas. Comments are on Slack canvases and tasks.`,
      });
    }
    const { workspaceId } = source;
    const { canvases } = yield* call((api) =>
      api.chatSurfaces.canvases({ path: { workspaceId } })
    );
    const entry = canvases.find(({ fileId }) => fileId === source.remoteId);
    return entry === undefined
      ? yield* new Unsupported({
          message: `${id} isn't in a conversation Avazal can reach. Use its chcv_…/<file> id.`,
        })
      : { conversationId: entry.conversationId, fileId: entry.fileId };
  });

const canvasSource = ({ conversationId, fileId }: Canvas): CommentSource => {
  const path = { conversationId, fileId };
  const inThread = (thread: string) => ({
    ...path,
    itemId: thread as ExternalId,
  });
  return {
    list: (request, thread) =>
      thread === undefined
        ? paginateFrom(
            "comments.list",
            request,
            (api) => api.chatSurfaces.canvasComments({ path }),
            ({ threads }) => [threads.map(threadOf), {}]
          )
        : paginateCursor("comments.list", request, (api, cursor) =>
            Effect.map(
              api.chatSurfaces.taskComments({
                path: inThread(thread),
                urlParams: { cursor },
              }),
              (page) => ({
                items: commentsOf(page, "slack", thread),
                nextCursor: page.hasMore ? page.nextCursor : null,
              })
            )
          ),
    create: ({ content, anchor, thread }) => {
      if (anchor !== undefined) {
        return Effect.map(
          call((api) =>
            api.chatSurfaces.startCanvasComment({
              path,
              payload: { block: anchor as never, content },
            })
          ),
          ({ threadId, message }) => commentOf(message, [], "slack", threadId)
        );
      }
      return thread === undefined
        ? Effect.fail(
            new Unsupported({
              message:
                "Pass anchor (passage text) to start a thread, or thread to reply in one.",
            })
          )
        : Effect.map(
            call((api) =>
              api.chatSurfaces.commentOnTask({
                path: inThread(thread),
                payload: { content },
              })
            ),
            (message) => commentOf(message, [], "slack", thread)
          );
    },
  };
};

const COMMENTABLE =
  "a task (Slack List item or Linear issue) or a Slack canvas (doc_… or chcv_…/<file>)";

/* The one place a target id picks what holds its comments. */
export const commentSourceOf = (id: string) =>
  Effect.flatMap(targetOf(id), (target) => {
    switch (target._tag) {
      case "ListItem":
      case "LinearIssue":
        return forTask(id);
      case "ChatFile":
        return Effect.succeed(canvasSource(target));
      case "Prefixed":
        return target.prefix === "doc"
          ? Effect.map(canvasOfDocument(id), canvasSource)
          : Effect.fail(new Unsupported({ message: `${id} has no comments. This takes ${COMMENTABLE}.` }));
      default:
        return Effect.fail(
          new Unsupported({ message: `${id} has no comments. This takes ${COMMENTABLE}.` })
        );
    }
  });
