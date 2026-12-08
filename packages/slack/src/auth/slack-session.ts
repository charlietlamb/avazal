import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import type { PostingPlan } from "@avazal/schema/agents/identity-posting";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { HttpClient } from "@effect/platform";
import { Clock, Effect, Option, Redacted, type Ref, type Schema } from "effect";
import {
  CanvasCommentRoots,
  CanvasSections,
  canvasCommentThreads,
  commentSnippet,
  sectionThreadTs,
} from "../canvas/canvas-comments";
import { conversationChanges } from "../mapping/conversations/conversation";
import {
  historyChanges,
  reactionsReplaced,
} from "../mapping/history/from-history";
import {
  formerMemberChanges,
  memberChanges,
  systemMemberChanges,
} from "../mapping/member";
import { fileUpserted } from "../mapping/messages/files";
import { emojiChanges } from "../mapping/rich-text/emoji";
import { commentChannel } from "../mapping/tasks/task-comments";
import { makeFiles } from "../provider/files/slack-files";
import { hasObservedMessageEmoji } from "../provider/reads/observed-message-emoji";
import type { ListSchemas } from "../provider/reads/slack-list-reads";
import { makePresence } from "../provider/reads/slack-presence";
import { setProfilePhoto } from "../provider/reads/slack-profile-photo";
import { threadReplies } from "../provider/reads/slack-replies";
import { makeSearch } from "../provider/reads/slack-search";
import { makeSurfaces } from "../provider/reads/slack-surfaces";
import {
  commentReadScope,
  makeTaskCommentContinuations,
} from "../provider/reads/task-comment-continuations";
import { readTaskCommentPage } from "../provider/reads/task-comment-page";
import { makeAdmin } from "../provider/writes/slack-admin";
import { makeColumnChecks } from "../provider/writes/slack-column-checks";
import {
  makeTaskComments,
  taskCommentsSince,
  taskCommentTarget,
} from "../provider/writes/slack-task-comments";
import { makeWrites } from "../provider/writes/slack-writes";
import type { AuthTest } from "../schemas/auth-test";
import { CommentRoots } from "../schemas/lists/list-comments";
import {
  ConversationInfo,
  ConversationOpen,
  ConversationsList,
  EmojiList,
  Empty,
  FileInfo,
  MessagePage,
  MessageReactionsGet,
  Permalink,
  ReactionsGet,
  UserInfo,
  UsersList,
} from "../schemas/responses";
import { nextCursor } from "../transport/cursor-stream";
import { pageLimit, type SlackMethod } from "../transport/tiers";
import {
  type Caller,
  lookupError,
  type Params,
  readError,
  type SlackWireShape,
  type WireError,
} from "../transport/wire";
import { mapWriteError } from "../transport/write-errors";

const ALREADY_REACTED: ReadonlySet<string> = new Set(["already_reacted"]);
const NOT_REACTED: ReadonlySet<string> = new Set(["no_reaction"]);
const ALREADY_PINNED: ReadonlySet<string> = new Set(["already_pinned"]);
const NOT_PINNED: ReadonlySet<string> = new Set(["no_pin"]);
const MESSAGE_GONE: ReadonlySet<string> = new Set(["message_not_found"]);

const CONVERSATION_TYPES = "public_channel,private_channel,mpim,im";
const PAGE_SIZE = 200;

const page = (
  changes: readonly ChatChange[],
  next: Option.Option<string>
): ChangePage => ({ changes, next });

export interface SessionDeps {
  readonly apiUrl?: string;
  readonly appListed: boolean;
  readonly commentContinuations?: Effect.Effect.Success<
    typeof makeTaskCommentContinuations
  >;
  readonly http: HttpClient.HttpClient;
  readonly identify: (
    token: Redacted.Redacted
  ) => Effect.Effect<AuthTest, WireError>;
  readonly listSchemas?: ListSchemas;
  readonly titles: Ref.Ref<ReadonlyMap<string, string>>;
  readonly wire: SlackWireShape;
}

export const makeSession = (
  deps: SessionDeps,
  token: Redacted.Redacted,
  plan?: PostingPlan
): ChatSession => {
  const continuations =
    deps.commentContinuations ?? Effect.runSync(makeTaskCommentContinuations);
  const caller = Effect.map(
    deps.identify(token),
    (who): Caller & { readonly self: ExternalId } => ({
      token,
      teamId: who.team_id,
      self: ExternalId.make(who.user_id),
    })
  );
  const raw = <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>
  ) =>
    Effect.flatMap(caller, (who) =>
      Effect.map(deps.wire.call(method, params, schema, who), (result) => ({
        result,
        self: who.self,
      }))
    );
  const read = <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>
  ) => raw(method, params, schema).pipe(Effect.mapError(readError));
  const lookup = <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>
  ) => raw(method, params, schema).pipe(Effect.mapError(lookupError));
  const readMessageReactions = <A, I>(
    conversationId: ExternalId,
    messageId: ExternalId,
    schema: Schema.Schema<A, I>
  ) =>
    lookup(
      "reactions.get",
      { channel: conversationId, timestamp: messageId, full: true },
      schema
    );
  const write = (
    method: SlackMethod,
    params: Params,
    settled: ReadonlySet<string> = new Set()
  ) =>
    raw(method, params, Empty).pipe(
      Effect.asVoid,
      Effect.catchIf(
        (error) => error._tag === "SlackApiError" && settled.has(error.error),
        () => Effect.void
      ),
      Effect.mapError(mapWriteError)
    );
  const writeCall = <A, I>(
    method: SlackMethod,
    params: Params,
    schema: Schema.Schema<A, I>
  ) => raw(method, params, schema).pipe(Effect.mapError(mapWriteError));
  const { download, fileStream } = makeFiles({
    apiUrl: deps.apiUrl,
    call: writeCall,
    http: deps.http,
    token,
  });
  const writes = makeWrites({
    http: deps.http,
    titles: deps.titles,
    call: writeCall,
    plan,
  });
  const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

  const conversationInfo = (conversationId: ExternalId) =>
    Effect.gen(function* () {
      const { result, self } = yield* lookup(
        "conversations.info",
        { channel: conversationId },
        ConversationInfo
      );
      return page(
        conversationChanges(result.channel, self, yield* now),
        Option.none()
      );
    });

  const session: ChatSession = {
    listConversations: (cursor) =>
      Effect.gen(function* () {
        const { result, self } = yield* read(
          "users.conversations",
          {
            types: CONVERSATION_TYPES,
            limit: PAGE_SIZE,
            cursor: Option.getOrUndefined(cursor),
          },
          ConversationsList
        );
        const at = yield* now;
        return page(
          result.channels.flatMap((channel) =>
            conversationChanges({ ...channel, is_member: true }, self, at)
          ),
          nextCursor(result)
        );
      }),
    conversationInfo,
    history: (conversationId, request) =>
      Effect.map(
        lookup(
          "conversations.history",
          {
            channel: conversationId,
            limit: pageLimit(
              "conversations.history",
              deps.appListed,
              request.limit
            ),
            latest: request.before,
            inclusive: false,
            include_all_metadata: true,
          },
          MessagePage
        ),
        ({ result }) =>
          page(
            historyChanges(conversationId, result.messages),
            result.has_more === true
              ? Option.fromNullable(result.messages.at(-1)?.ts)
              : Option.none()
          )
      ),
    replies: (conversationId, rootId) =>
      threadReplies(
        (params) =>
          Effect.map(
            lookup(
              "conversations.replies",
              { ...params, include_all_metadata: true },
              MessagePage
            ),
            ({ result }) => result
          ),
        {
          conversationId,
          rootId,
          limit: pageLimit("conversations.replies", deps.appListed, 200),
        }
      ),
    listMembers: (cursor) =>
      Effect.map(
        read(
          "users.list",
          { limit: PAGE_SIZE, cursor: Option.getOrUndefined(cursor) },
          UsersList
        ),
        ({ result }) =>
          page(
            [
              ...(Option.isNone(cursor) ? systemMemberChanges : []),
              ...result.members.flatMap(memberChanges),
            ],
            nextCursor(result)
          )
      ),
    memberInfo: (memberId) =>
      raw("users.info", { user: memberId }, UserInfo).pipe(
        Effect.map(({ result }) =>
          page(memberChanges(result.user), Option.none())
        ),
        Effect.catchIf(
          (error) =>
            error._tag === "SlackApiError" && error.error === "user_not_found",
          () =>
            Effect.succeed(page(formerMemberChanges(memberId), Option.none()))
        ),
        Effect.mapError(readError)
      ),
    listEmoji: () =>
      Effect.map(read("emoji.list", {}, EmojiList), ({ result }) =>
        page(emojiChanges(result.emoji), Option.none())
      ),
    fileInfo: (fileId) =>
      Effect.gen(function* () {
        const { result } = yield* lookup(
          "files.info",
          { file: fileId },
          FileInfo
        );
        return page(
          [fileUpserted(fileId, result.file, yield* now)],
          Option.none()
        );
      }),
    fileStream,
    reactions: (conversationId, messageId) =>
      Effect.map(
        readMessageReactions(conversationId, messageId, ReactionsGet),
        ({ result }) =>
          page(
            [reactionsReplaced(conversationId, messageId, result.message)],
            Option.none()
          )
      ),
    hasObservedEmoji: (conversationId, messageId, name, url) =>
      readMessageReactions(conversationId, messageId, MessageReactionsGet).pipe(
        Effect.map(({ result }) =>
          hasObservedMessageEmoji(result, conversationId, messageId, name, url)
        ),
        Effect.withSpan("SlackSession.hasObservedEmoji")
      ),
    markRead: (conversationId, messageId) =>
      write("conversations.mark", { channel: conversationId, ts: messageId }),
    react: (conversationId, messageId, emoji) =>
      write(
        "reactions.add",
        { channel: conversationId, timestamp: messageId, name: emoji },
        ALREADY_REACTED
      ),
    unreact: (conversationId, messageId, emoji) =>
      write(
        "reactions.remove",
        { channel: conversationId, timestamp: messageId, name: emoji },
        NOT_REACTED
      ),
    pin: (conversationId, messageId) =>
      write(
        "pins.add",
        { channel: conversationId, timestamp: messageId },
        ALREADY_PINNED
      ),
    unpin: (conversationId, messageId) =>
      write(
        "pins.remove",
        { channel: conversationId, timestamp: messageId },
        NOT_PINNED
      ),
    remove: (conversationId, messageId) =>
      write(
        "chat.delete",
        { channel: conversationId, ts: messageId },
        MESSAGE_GONE
      ),
    permalink: (conversationId, messageId) =>
      Effect.map(
        read(
          "chat.getPermalink",
          { channel: conversationId, message_ts: messageId },
          Permalink
        ),
        ({ result }) => result.permalink
      ),
    openDm: (memberIds) =>
      raw(
        "conversations.open",
        { users: memberIds.join(","), return_im: true },
        ConversationOpen
      ).pipe(
        Effect.mapError(mapWriteError),
        Effect.flatMap(({ result }) =>
          conversationInfo(ExternalId.make(result.channel.id))
        )
      ),
    setPhoto: (request) =>
      Effect.flatMap(caller.pipe(Effect.mapError(mapWriteError)), (who) =>
        setProfilePhoto(deps.wire, who, request)
      ),
    ...makePresence({ read, write, now }),
    ...makeSearch(read),
    ...makeColumnChecks(raw),
    ...writes,
    ...makeSurfaces({
      call: writeCall,
      download,
      listed: deps.appListed,
      ...(deps.listSchemas === undefined ? {} : { schemas: deps.listSchemas }),
    }),
    ...makeAdmin({
      conversationInfo,
      lookup,
      now,
      read,
      write: writeCall,
      writeVoid: write,
      self: Effect.map(caller, (who) => who.self).pipe(
        Effect.mapError(readError)
      ),
    }),
  };
  return {
    ...session,
    canvasComments: (fileId) =>
      Effect.gen(function* () {
        const channel = commentChannel(fileId);
        if (channel === null) {
          return { threads: [], complete: true };
        }
        const { result } = yield* read(
          "conversations.history",
          {
            channel,
            limit: pageLimit("conversations.history", deps.appListed, 200),
          },
          CanvasCommentRoots
        );
        return canvasCommentThreads(result);
      }).pipe(Effect.withSpan("SlackSession.canvasComments")),
    startCanvasComment: (fileId, block) =>
      Effect.gen(function* () {
        const channel = commentChannel(fileId);
        const { result } = yield* writeCall(
          "canvases.sections.lookup",
          {
            canvas_id: fileId,
            criteria: JSON.stringify({ contains_text: block }),
          },
          CanvasSections
        );
        const section = result.sections[0];
        if (channel === null || section === undefined) {
          return yield* new Rejected({
            reason: "This section isn't in the canvas any more",
          });
        }
        const opened = yield* writeCall(
          "conversations.replies",
          {
            channel,
            ts: sectionThreadTs(section.id),
            content_snippet: commentSnippet(block),
            limit: "1",
          },
          CanvasCommentRoots
        );
        const root = opened.result.messages.find((message) => message !== null);
        if (root === undefined || root === null) {
          return yield* new Rejected({
            reason: "Slack didn't start the comment thread",
          });
        }
        return ExternalId.make(root.ts);
      }).pipe(
        Effect.withSpan("SlackSession.startCanvasComment"),
        Effect.annotateLogs({ fileId })
      ),
    taskCommentTarget: taskCommentTarget((channel) =>
      Effect.map(
        read(
          "conversations.history",
          {
            channel,
            limit: pageLimit(
              "conversations.history",
              deps.appListed,
              PAGE_SIZE
            ),
          },
          CommentRoots
        ),
        ({ result }) => result
      )
    ),
    taskCommentsSince: taskCommentsSince((channel, ts, oldest) =>
      Effect.map(
        read(
          "conversations.replies",
          {
            channel,
            ts,
            oldest,
            limit: pageLimit("conversations.replies", deps.appListed, 15),
          },
          MessagePage
        ),
        ({ result }) => result
      )
    ),
    ...makeTaskComments({
      send: session.send,
      replies: (channel, ts, before) =>
        deps.appListed
          ? Effect.map(
              readTaskCommentPage(
                (cursor) =>
                  Effect.map(
                    read(
                      "conversations.replies",
                      {
                        channel,
                        ts,
                        cursor,
                        latest: before,
                        limit: pageLimit(
                          "conversations.replies",
                          deps.appListed,
                          PAGE_SIZE
                        ),
                      },
                      MessagePage
                    ),
                    ({ result }) => result
                  ),
                ts,
                14,
                before
              ),
              ({ messages, next }) =>
                page(historyChanges(channel, messages), next)
            )
          : Effect.gen(function* () {
              const who = yield* caller.pipe(Effect.mapError(readError));
              const scope = JSON.stringify([
                commentReadScope(
                  Redacted.value(token),
                  who.teamId ?? "",
                  who.self
                ),
                channel,
                ts,
              ]);
              const result = yield* continuations(
                scope,
                ts,
                (cursor, latest) =>
                  Effect.map(
                    read(
                      "conversations.replies",
                      {
                        channel,
                        ts,
                        cursor,
                        latest,
                        limit: pageLimit(
                          "conversations.replies",
                          false,
                          PAGE_SIZE
                        ),
                      },
                      MessagePage
                    ),
                    ({ result }) => result
                  ),
                before
              );
              return {
                ...page(historyChanges(channel, result.messages), result.next),
                ...(result.continuation === undefined
                  ? {}
                  : { continuation: result.continuation }),
              };
            }),
    }),
  };
};
