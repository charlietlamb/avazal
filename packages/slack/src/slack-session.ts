import type { ChatChange } from "@avazal/chat/changes";
import type { ChangePage, ChatSession } from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import { type HttpClient, HttpClientRequest } from "@effect/platform";
import type { ResponseError } from "@effect/platform/HttpClientError";
import {
  Clock,
  Effect,
  Option,
  Redacted,
  type Ref,
  type Schema,
  Stream,
} from "effect";
import { nextCursor } from "./cursor-pages";
import { conversationChanges } from "./mapping/conversation";
import { emojiChanges } from "./mapping/emoji";
import { fileUpserted } from "./mapping/files";
import { historyChanges } from "./mapping/from-history";
import {
  formerMemberChanges,
  memberChanges,
  systemMemberChanges,
} from "./mapping/member";
import { recentQuery } from "./mapping/search";
import { olderThan, searchGlimpse } from "./mapping/search-glimpse";
import type { AuthTest } from "./schemas/auth-test";
import {
  ConversationInfo,
  ConversationOpen,
  ConversationsList,
  EmojiList,
  Empty,
  FileInfo,
  MessagePage,
  Permalink,
  PresenceInfo,
  SearchMessages,
  UserInfo,
  UsersList,
} from "./schemas/responses";
import { makeAdmin } from "./slack-admin";
import { setProfilePhoto } from "./slack-profile-photo";
import { makeSurfaces } from "./slack-surfaces";
import { makeTaskComments } from "./slack-task-comments";
import { makeWrites, mapWriteError } from "./slack-writes";
import { pageLimit, type SlackMethod } from "./tiers";
import {
  type Caller,
  type Params,
  readError,
  type SlackWireShape,
  type WireError,
} from "./wire";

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

const SLACK_FILE_HOSTS = ["slack.com", "slack-files.com"] as const;

export const slackHosted = (url: string, apiUrl?: string) => {
  if (!URL.canParse(url)) {
    return false;
  }
  const { hostname, origin, protocol } = new URL(url);
  if (
    apiUrl !== undefined &&
    URL.canParse(apiUrl) &&
    origin === new URL(apiUrl).origin
  ) {
    return true;
  }
  return (
    protocol === "https:" &&
    SLACK_FILE_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`)
    )
  );
};

export interface SessionDeps {
  readonly apiUrl?: string;
  readonly appListed: boolean;
  readonly http: HttpClient.HttpClient;
  readonly identify: (
    token: Redacted.Redacted
  ) => Effect.Effect<AuthTest, WireError>;
  readonly titles: Ref.Ref<ReadonlyMap<string, string>>;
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
  const writes = makeWrites({
    http: deps.http,
    titles: deps.titles,
    call: writeCall,
  });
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

  const signedGet = (url: string) =>
    slackHosted(url, deps.apiUrl)
      ? Effect.succeed(
          HttpClientRequest.get(url).pipe(
            HttpClientRequest.bearerToken(Redacted.value(token))
          )
        )
      : Effect.fail(
          new Rejected({ reason: "This file isn't stored in Slack" })
        );

  const download = (url: string): Effect.Effect<string, ChatWriteError> =>
    signedGet(url).pipe(
      Effect.flatMap(deps.http.execute),
      Effect.flatMap(
        (response): Effect.Effect<string, Rejected | ResponseError> =>
          response.status >= 200 && response.status < 300
            ? response.text
            : Effect.fail(
                new Rejected({ reason: "Slack didn't return this file" })
              )
      ),
      Effect.catchTags({
        RequestError: () =>
          Effect.fail(new Transient({ reason: "slack file unreachable" })),
        ResponseError: () =>
          Effect.fail(new Transient({ reason: "slack file unreachable" })),
      })
    );

  const fileUrl = (fileId: ExternalId, variant: "thumb" | "full") =>
    Effect.map(
      writeCall("files.info", { file: fileId }, FileInfo),
      ({ result }) =>
        Option.fromNullable(
          variant === "thumb"
            ? (result.file.thumb_480 ??
                result.file.thumb_360 ??
                result.file.thumb_video ??
                result.file.url_private)
            : result.file.url_private
        )
    );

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
    recentMessages: (request) =>
      Effect.map(
        read(
          "search.messages",
          {
            query: recentQuery(request),
            sort: "timestamp",
            sort_dir: "desc",
            count: request.count,
            page: request.page,
          },
          SearchMessages
        ),
        ({ result }) => {
          const glimpses = result.messages.matches
            .flatMap((raw) => searchGlimpse(raw) ?? [])
            .filter(olderThan(request.before));
          return {
            changes: glimpses.flatMap((glimpse) => glimpse.changes),
            matches: glimpses.map((glimpse) => glimpse.match),
            pages: result.messages.paging?.pages ?? 1,
          };
        }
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
    fileInfo: (fileId) =>
      Effect.gen(function* () {
        const { result } = yield* read(
          "files.info",
          { file: fileId },
          FileInfo
        );
        return page(
          [fileUpserted(fileId, result.file, yield* now)],
          Option.none()
        );
      }),
    fileStream: (fileId, variant, range) =>
      Effect.gen(function* () {
        const url = yield* fileUrl(fileId, variant);
        if (Option.isNone(url)) {
          return yield* new Rejected({ reason: "This file has no download" });
        }
        const signed = yield* signedGet(url.value);
        const request =
          range === undefined
            ? signed
            : HttpClientRequest.setHeader(signed, "range", range);
        const response = yield* deps.http
          .execute(request)
          .pipe(
            Effect.mapError(
              () => new Transient({ reason: "slack file unreachable" })
            )
          );
        if (response.status < 200 || response.status >= 300) {
          return yield* new Rejected({
            reason: "Slack didn't return this file",
          });
        }
        const length = Number(response.headers["content-length"]);
        return {
          bytes: response.stream.pipe(
            Stream.mapError(
              () => new Transient({ reason: "slack file stream failed" })
            )
          ),
          contentLength:
            Number.isInteger(length) && length >= 0 ? length : null,
          contentRange:
            response.status === 206
              ? (response.headers["content-range"] ?? null)
              : null,
          contentType: response.headers["content-type"] ?? null,
        };
      }),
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
    setPhoto: (request) =>
      Effect.flatMap(caller.pipe(Effect.mapError(mapWriteError)), (who) =>
        setProfilePhoto(deps.wire, who, request)
      ),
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
    ...writes,
    ...makeSurfaces({ call: writeCall, download }),
    ...makeAdmin({
      conversationInfo,
      now,
      read,
      write: writeCall,
      writeVoid: write,
      self: Effect.map(caller, (who) => who.self).pipe(
        Effect.mapError(readError)
      ),
    }),
  };
  return { ...session, ...makeTaskComments(session) };
};
