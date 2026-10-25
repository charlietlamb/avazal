import type { ChatChange } from "@avazal/chat/changes";
import type { ChangePage, ChatSession } from "@avazal/chat/chat-provider";
import { type ChatProviderError, Rejected } from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import { Clock, Effect, Option, Redacted, Schema, Stream } from "effect";
import { conversationChanges } from "./mapping/conversation";
import { emojiChanges } from "./mapping/emoji";
import { historyChanges } from "./mapping/from-history";
import { memberChanges } from "./mapping/member";
import { SlackFile } from "./schemas/file";
import {
  type AuthTest,
  ConversationInfo,
  ConversationOpen,
  ConversationsList,
  EmojiList,
  Empty,
  MessagePage,
  Permalink,
  PresenceInfo,
  UserInfo,
  UsersList,
} from "./schemas/responses";
import { pageLimit, type SlackMethod } from "./tiers";
import {
  type Caller,
  nextCursor,
  type Params,
  type SlackWireShape,
  type WireError,
} from "./wire";

const CONVERSATION_TYPES = "public_channel,private_channel,mpim,im";
const PAGE_SIZE = 200;
const FileInfo = Schema.Struct({ file: SlackFile });

const readError = (error: WireError): ChatProviderError =>
  error._tag === "SlackApiError"
    ? new Transient({ reason: `slack ${error.method} ${error.error}` })
    : error;

const writeError = (error: WireError): ChatProviderError | Rejected =>
  error._tag === "SlackApiError"
    ? new Rejected({ reason: error.error })
    : error;

const page = (
  changes: readonly ChatChange[],
  next: Option.Option<string>
): ChangePage => ({ changes, next });

const notYet = (feature: string) =>
  Effect.fail(new Rejected({ reason: `${feature} is not supported yet` }));

export interface SessionDeps {
  readonly appListed: boolean;
  readonly http: HttpClient.HttpClient;
  readonly identify: (
    token: Redacted.Redacted
  ) => Effect.Effect<AuthTest, WireError>;
  readonly wire: SlackWireShape;
}

export const makeSession = (
  deps: SessionDeps,
  token: Redacted.Redacted
): ChatSession => {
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
  const write = (method: SlackMethod, params: Params) =>
    raw(method, params, Empty).pipe(Effect.mapError(writeError), Effect.asVoid);
  const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

  const conversationInfo = (conversationId: ExternalId) =>
    Effect.gen(function* () {
      const { result, self } = yield* read(
        "conversations.info",
        { channel: conversationId },
        ConversationInfo
      );
      return page(
        conversationChanges(result.channel, self, yield* now),
        Option.none()
      );
    });

  const fileUrl = (fileId: ExternalId, variant: "thumb" | "full") =>
    Effect.map(read("files.info", { file: fileId }, FileInfo), ({ result }) =>
      Option.fromNullable(
        variant === "thumb"
          ? (result.file.thumb_480 ?? result.file.thumb_360)
          : result.file.url_private
      )
    );

  return {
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
        read(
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
      Effect.map(
        read(
          "conversations.replies",
          {
            channel: conversationId,
            ts: rootId,
            limit: pageLimit("conversations.replies", deps.appListed, 200),
          },
          MessagePage
        ),
        ({ result }) =>
          page(
            historyChanges(conversationId, result.messages),
            nextCursor(result)
          )
      ),
    listMembers: (cursor) =>
      Effect.map(
        read(
          "users.list",
          { limit: PAGE_SIZE, cursor: Option.getOrUndefined(cursor) },
          UsersList
        ),
        ({ result }) =>
          page(result.members.flatMap(memberChanges), nextCursor(result))
      ),
    memberInfo: (memberId) =>
      Effect.map(
        read("users.info", { user: memberId }, UserInfo),
        ({ result }) => page(memberChanges(result.user), Option.none())
      ),
    listEmoji: () =>
      Effect.map(read("emoji.list", {}, EmojiList), ({ result }) =>
        page(emojiChanges(result.emoji), Option.none())
      ),
    listUsergroups: () => Effect.succeed(page([], Option.none())),
    presence: (memberIds) =>
      Effect.gen(function* () {
        const at = yield* now;
        const changes = yield* Effect.forEach(memberIds, (memberId) =>
          Effect.map(
            read("users.getPresence", { user: memberId }, PresenceInfo),
            ({ result }): ChatChange => ({
              _tag: "PresenceSeen",
              memberId,
              state: result.presence === "active" ? "active" : "away",
              at,
            })
          )
        );
        return page(changes, Option.none());
      }),
    fileStream: (fileId, variant) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const url = yield* fileUrl(fileId, variant);
          if (Option.isNone(url)) {
            return yield* new Transient({ reason: "slack file has no url" });
          }
          const response = yield* deps.http
            .execute(
              HttpClientRequest.get(url.value).pipe(
                HttpClientRequest.bearerToken(Redacted.value(token))
              )
            )
            .pipe(
              Effect.mapError(
                () => new Transient({ reason: "slack file unreachable" })
              )
            );
          return response.stream.pipe(
            Stream.mapError(
              () => new Transient({ reason: "slack file stream failed" })
            )
          );
        })
      ),
    markRead: (conversationId, messageId) =>
      write("conversations.mark", { channel: conversationId, ts: messageId }),
    react: (conversationId, messageId, emoji) =>
      write("reactions.add", {
        channel: conversationId,
        timestamp: messageId,
        name: emoji,
      }),
    unreact: (conversationId, messageId, emoji) =>
      write("reactions.remove", {
        channel: conversationId,
        timestamp: messageId,
        name: emoji,
      }),
    pin: (conversationId, messageId) =>
      write("pins.add", { channel: conversationId, timestamp: messageId }),
    unpin: (conversationId, messageId) =>
      write("pins.remove", { channel: conversationId, timestamp: messageId }),
    remove: (conversationId, messageId) =>
      write("chat.delete", { channel: conversationId, ts: messageId }),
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
        Effect.mapError(writeError),
        Effect.flatMap(({ result }) =>
          conversationInfo(ExternalId.make(result.channel.id))
        )
      ),
    setDnd: (until) =>
      Effect.gen(function* () {
        if (until === null) {
          return yield* write("dnd.endSnooze", {});
        }
        const minutes = Math.max(
          1,
          Math.ceil(
            (until.getTime() - (yield* Clock.currentTimeMillis)) / 60_000
          )
        );
        return yield* write("dnd.setSnooze", { num_minutes: minutes });
      }),
    setPresence: (state) => write("users.setPresence", { presence: state }),
    setStatus: (status) =>
      write("users.profile.set", {
        profile: JSON.stringify({
          status_text: status.text,
          status_emoji: status.emoji ?? "",
          status_expiration:
            status.expiresAt === null
              ? 0
              : Math.floor(status.expiresAt.getTime() / 1000),
        }),
      }),
    send: () => notYet("sending"),
    edit: () => notYet("editing"),
    upload: () => notYet("uploading"),
  };
};
