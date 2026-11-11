import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type {
  ChangePage,
  SendRequest,
} from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Option, Ref } from "effect";
import {
  type SandboxState,
  sandboxMessage,
  sandboxNow,
  tsOf,
} from "./chat-sandbox-message";
import { makeSandboxPending } from "./chat-sandbox-pending";
import type { makeSandboxSurfaces } from "./chat-sandbox-surfaces";

const empty: ChangePage = { changes: [], next: Option.none() };

const unavailable = Effect.fail(
  new Rejected({ reason: "Not available in the sandbox" })
);

interface SandboxSessionDeps {
  readonly nextMicros: Effect.Effect<number>;
  readonly state: Ref.Ref<SandboxState>;
  readonly surfaces: Effect.Effect.Success<typeof makeSandboxSurfaces>;
}

export const makeSandboxSession =
  ({ state, surfaces, nextMicros }: SandboxSessionDeps) =>
  (self: ExternalId): ChatSession => {
    const nextTs = Effect.map(nextMicros, tsOf);
    const pending = makeSandboxPending({ state, nextMicros });
    const send = (conversationId: ExternalId, request: SendRequest) =>
      Effect.gen(function* () {
        const id = yield* nextTs;
        const { files } = yield* Ref.get(state);
        const uploaded = request.fileIds.flatMap((fileId) => {
          const file = files.get(fileId);
          return file === undefined ? [] : [file];
        });
        const changes: readonly ChatChange[] = [
          ...uploaded.map(
            (file): ChatChange => ({
              _tag: "FileUpserted",
              file,
              source: { url: null, thumbUrl: null },
            })
          ),
          {
            _tag: "MessageUpserted",
            conversationId,
            message: sandboxMessage(id, self, request.content, {
              fileIds: uploaded.map((file) => file.id),
              pinned: false,
              thread:
                request.threadRootId === undefined
                  ? null
                  : {
                      rootId: request.threadRootId,
                      replyCount: 0,
                      replyMemberIds: [],
                      latestReplyAt: null,
                      broadcast: request.broadcast,
                      locked: false,
                    },
            }),
          },
        ];
        return { messageId: id, changes };
      });

    return {
      ...surfaces,
      listConversations: () => Effect.succeed(empty),
      conversationInfo: () => Effect.succeed(empty),
      history: () => Effect.succeed(empty),
      replies: () => Effect.succeed(empty),
      reactions: () => Effect.succeed(empty),
      listMembers: () => Effect.succeed(empty),
      memberInfo: () => Effect.succeed(empty),
      listEmoji: () => Effect.succeed(empty),
      listUsergroups: () => Effect.succeed(empty),
      presence: () => Effect.succeed(empty),
      fileInfo: () => Effect.succeed(empty),
      fileStream: () => unavailable,
      markRead: () => Effect.void,
      react: () => Effect.void,
      unreact: () => Effect.void,
      pin: () => Effect.void,
      unpin: () => Effect.void,
      remove: () => Effect.void,
      permalink: (conversationId, messageId) =>
        Effect.succeed(
          `https://sandbox.avazal.local/archives/${conversationId}/p${messageId.replace(".", "")}`
        ),
      openDm: () => unavailable,
      listChannels: () => Effect.succeed({ ...empty, memberCounts: new Map() }),
      createConversation: (request) =>
        Effect.gen(function* () {
          const at = yield* sandboxNow;
          const externalId = ExternalId.make(
            `C${(yield* nextMicros).toString(36).toUpperCase()}`
          );
          const changes: readonly ChatChange[] = [
            {
              _tag: "ConversationUpserted",
              conversation: {
                externalId,
                kind: request.private ? "private" : "channel",
                name: request.name,
                topic: null,
                purpose: request.purpose ?? null,
                dmMemberId: null,
                shared: "none",
                archived: false,
                readOnly: false,
                postingRestricted: false,
                threadsRestricted: false,
                tabs: [],
                huddle: null,
                createdBy: self,
                createdAt: at,
              },
            },
            {
              _tag: "MembershipSet",
              conversationId: externalId,
              memberId: self,
              state: "joined",
              at,
            },
          ];
          return { changes, next: Option.none() };
        }),
      updateConversation: () => unavailable,
      lifecycle: (conversationId, action) =>
        action === "join" || action === "leave"
          ? Effect.map(sandboxNow, (at): readonly ChatChange[] => [
              {
                _tag: "MembershipSet",
                conversationId,
                memberId: self,
                state: action === "join" ? "joined" : "left",
                at,
              },
            ])
          : unavailable,
      conversationMembers: () => Effect.succeed(empty),
      invite: () => unavailable,
      kick: () => unavailable,
      searchMessages: () => Effect.succeed({ matches: [], total: 0 }),
      recentMessages: () =>
        Effect.succeed({ changes: [], matches: [], pages: 0 }),
      setProfile: () => Effect.void,
      teamInfo: () => Effect.succeed(empty),
      setDnd: () => Effect.void,
      setPresence: () => Effect.void,
      setStatus: () => Effect.void,
      send,
      sentMessage: () => unavailable,
      edit: (conversationId, messageId, content) =>
        Effect.map(sandboxNow, (editedAt): readonly ChatChange[] => [
          {
            _tag: "MessageUpserted",
            conversationId,
            message: sandboxMessage(messageId, self, content, { editedAt }),
          },
        ]),
      ...pending,
    };
  };
