import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { contentOf, optionalContentOf } from "@avazal/schema/public/body";
import type { PublicMessage } from "@avazal/schema/public/messages";
import { HttpServerResponse } from "@effect/platform";
import { Array as Arr, Effect } from "effect";
import { delegate } from "../delegate";
import type { InternalClient } from "../internal-api";
import { expectTarget, unsupported } from "../target";
import { chatDraft, chatMessages, chatScheduled } from "./shape-slack";
import { conversationOf, workspaceIn } from "./slack-ids";
import { listSlack } from "./slack-list";
import type { MessageProvider } from "./types";

const TAKES = "a chat message (chcv_…@<ts>), draft or scheduled message";

const notFound = HttpServerResponse.unsafeJson(
  { _tag: "NotFound" },
  { status: 404 }
);

const target = (id: string) =>
  expectTarget(id, ["ChatMessage", "ChatDraft", "ChatScheduled"], TAKES);

type Target = Effect.Effect.Success<ReturnType<typeof target>>;

const needBody = (body: Parameters<typeof contentOf>[0]) =>
  body.text === undefined && body.content === undefined
    ? unsupported("Pass text or content.")
    : Effect.succeed(contentOf(body));

const readMessage = (
  api: InternalClient,
  conversationId: ConversationId,
  messageId: ExternalId
) => api.chatRead.replies({ path: { conversationId, messageId } });

const messageContext = (
  api: InternalClient,
  conversationId: ConversationId,
  messageId: ExternalId
) =>
  Effect.gen(function* () {
    const page = yield* readMessage(api, conversationId, messageId);
    const rootId = page.root.thread?.rootId ?? null;
    const thread =
      rootId === null || rootId === messageId
        ? page
        : yield* readMessage(api, conversationId, rootId);
    const members = Arr.dedupeWith(
      [...page.members, ...thread.members],
      (a, b) => a.workspaceId === b.workspaceId && a.externalId === b.externalId
    );
    const shape = chatMessages(members);
    return {
      message: shape(page.root),
      thread:
        rootId === null
          ? null
          : { root: shape(thread.root), replies: thread.replies.map(shape) },
    };
  });

const unsentOf = (api: InternalClient, found: Target) =>
  Effect.gen(function* () {
    const workspaceId = yield* workspaceIn(api, found.conversationId);
    if (found._tag === "ChatDraft") {
      const { drafts } = yield* api.chatSaved.drafts({
        urlParams: { workspaceId },
      });
      return drafts.find(
        (draft) =>
          draft.conversationId === found.conversationId &&
          (draft.threadRootId ?? undefined) === found.threadRootId
      );
    }
    const scheduled = yield* api.chatWrite.scheduled({ path: { workspaceId } });
    return scheduled.find(
      (message) =>
        found._tag === "ChatScheduled" && message.id === found.scheduledId
    );
  });

const post = (
  api: InternalClient,
  conversationId: ConversationId,
  content: RichText,
  options: {
    readonly broadcast?: boolean;
    readonly sendAt?: Date;
    readonly threadRootId?: ExternalId;
  }
) =>
  options.sendAt === undefined
    ? api.chatWrite
        .send({
          path: { conversationId },
          payload: {
            content,
            threadRootId: options.threadRootId,
            broadcast: options.broadcast ?? false,
            fileIds: [],
          },
        })
        .pipe(Effect.map(chatMessages([])))
    : api.chatWrite
        .schedule({
          path: { conversationId },
          payload: {
            content,
            threadRootId: options.threadRootId,
            broadcast: options.broadcast ?? false,
            fileIds: [],
            sendAt: options.sendAt,
          },
          headers: {},
        })
        .pipe(Effect.map(chatScheduled));

const saveDraft = (
  api: InternalClient,
  conversationId: ConversationId,
  threadRootId: ExternalId | undefined,
  content: RichText
) =>
  api.chatSaved
    .saveDraft({
      payload: {
        conversationId,
        threadRootId: threadRootId ?? null,
        content,
        files: [],
        source: "avazal",
      },
    })
    .pipe(Effect.map(chatDraft));

const discard = (api: InternalClient, found: Target) => {
  switch (found._tag) {
    case "ChatMessage":
      return api.chatWrite.remove({
        path: {
          conversationId: found.conversationId,
          messageId: found.messageId,
        },
      });
    case "ChatDraft":
      return api.chatSaved.deleteDraft({
        urlParams: {
          conversationId: found.conversationId,
          threadRootId: found.threadRootId,
        },
      });
    default:
      return api.chatWrite.unschedule({
        path: {
          conversationId: found.conversationId,
          scheduledId: found.scheduledId,
        },
        headers: {},
      });
  }
};

const placeOf = (payload: {
  readonly conversation?: string;
  readonly thread?: string;
}) =>
  Effect.gen(function* () {
    const root =
      payload.thread === undefined
        ? undefined
        : yield* expectTarget(
            payload.thread,
            ["ChatMessage"],
            "a chat message (chcv_…@<ts>)"
          );
    const conversationId =
      payload.conversation === undefined
        ? root?.conversationId
        : yield* conversationOf(payload.conversation);
    if (conversationId === undefined) {
      return yield* unsupported("Pass conversation or thread.");
    }
    return { conversationId, threadRootId: root?.messageId };
  });

export const slackMessages: MessageProvider = {
  list: listSlack,

  sends: ({ draft }) => draft !== true,

  get: (id) =>
    Effect.flatMap(target(id), (found) =>
      delegate((api) =>
        Effect.gen(function* () {
          if (found._tag === "ChatMessage") {
            return yield* messageContext(
              api,
              found.conversationId,
              found.messageId
            );
          }
          const unsent = yield* unsentOf(api, found);
          if (unsent === undefined) {
            return notFound;
          }
          return {
            message:
              "sendAt" in unsent ? chatScheduled(unsent) : chatDraft(unsent),
            thread: null,
          };
        })
      )
    ),

  create: (payload) =>
    Effect.gen(function* () {
      if (payload.forward !== undefined) {
        const source = yield* expectTarget(
          payload.forward,
          ["ChatMessage"],
          "a chat message (chcv_…@<ts>)"
        );
        const destination = yield* conversationOf(payload.conversation ?? "");
        return yield* delegate((api) =>
          api.chatWrite
            .forward({
              path: {
                conversationId: source.conversationId,
                messageId: source.messageId,
              },
              payload: {
                conversationId: destination,
                note: optionalContentOf(payload),
              },
            })
            .pipe(Effect.map(chatMessages([])))
        );
      }
      const place = yield* placeOf(payload);
      const content = yield* needBody(payload);
      return yield* delegate((api) =>
        payload.draft === true
          ? saveDraft(api, place.conversationId, place.threadRootId, content)
          : post(api, place.conversationId, content, {
              broadcast: payload.broadcast,
              sendAt: payload.sendAt,
              threadRootId: place.threadRootId,
            })
      );
    }),

  update: ({ id, ...changes }) =>
    Effect.gen(function* () {
      const found = yield* target(id);
      const content =
        changes.text === undefined && changes.content === undefined
          ? null
          : yield* needBody(changes);
      if (
        found._tag !== "ChatMessage" &&
        (changes.pinned !== undefined ||
          changes.read !== undefined ||
          changes.saved !== undefined ||
          changes.done !== undefined)
      ) {
        return yield* unsupported(
          "Pinned, read, saved and done apply to posted messages."
        );
      }
      if (found._tag === "ChatScheduled" || changes.sendAt !== undefined) {
        return yield* unsupported(
          "Scheduled chat messages can't be changed: delete it and create it again."
        );
      }
      if (
        changes.recipients !== undefined ||
        changes.subject !== undefined ||
        changes.attachments !== undefined ||
        changes.stale !== undefined
      ) {
        return yield* unsupported(
          "Recipients, subject, attachments and stale apply to email."
        );
      }
      return yield* delegate((api) =>
        Effect.gen(function* () {
          if (found._tag === "ChatDraft") {
            return content === null
              ? ((yield* unsentOf(api, found)) ?? null)
              : yield* saveDraft(
                  api,
                  found.conversationId,
                  found.threadRootId,
                  content
                );
          }
          const { conversationId, messageId } = found;
          const path = { conversationId, messageId };
          if (content !== null) {
            yield* api.chatWrite.edit({ path, payload: { content } });
          }
          if (changes.pinned !== undefined) {
            yield* changes.pinned
              ? api.chatWrite.pin({ path })
              : api.chatWrite.unpin({ path });
          }
          if (changes.read !== undefined) {
            const page = yield* readMessage(api, conversationId, messageId);
            yield* api.realtime.read({
              payload: {
                conversationId,
                messageId,
                threadRootId: page.root.thread?.rootId,
                unread: !changes.read,
              },
            });
          }
          if (changes.saved === null) {
            yield* api.chatSaved.deleteLater({
              urlParams: { conversationId, messageId },
            });
          } else if (changes.saved !== undefined) {
            yield* api.chatSaved.saveLater({
              payload: {
                conversationId,
                messageId,
                source: "avazal",
                state: changes.saved.state,
                remindAt: changes.saved.remindAt,
              },
            });
          }
          if (changes.done !== undefined) {
            yield* changes.done
              ? api.chatSaved.markActivityDone({
                  payload: { conversationId, messageId },
                })
              : api.chatSaved.undoActivityDone({
                  urlParams: { conversationId, messageId },
                });
          }
          return (yield* messageContext(api, conversationId, messageId))
            .message;
        })
      ) as ReturnType<MessageProvider["update"]>;
    }),

  delete: (id) =>
    Effect.flatMap(target(id), (found) =>
      Effect.map(
        delegate((api) => discard(api, found)),
        (result) =>
          HttpServerResponse.isServerResponse(result)
            ? result
            : { id, restored: null }
      )
    ),

  send: ({ id, sendAt }) =>
    Effect.flatMap(
      expectTarget(
        id,
        ["ChatDraft", "ChatScheduled"],
        "a chat draft or scheduled message"
      ),
      (found) =>
        delegate((api) =>
          Effect.gen(function* () {
            const unsent = yield* unsentOf(api, found);
            if (unsent === undefined) {
              return notFound;
            }
            yield* discard(api, found);
            return yield* post(api, found.conversationId, unsent.content, {
              sendAt,
              threadRootId: unsent.threadRootId ?? undefined,
            });
          })
        )
    ),
} satisfies MessageProvider;

export type { PublicMessage };
