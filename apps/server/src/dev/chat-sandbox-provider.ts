import type { ChatChange, IncomingMessage } from "@avazal/chat/changes";
import type {
  ChangePage,
  ChatProviderShape,
  ChatSession,
  ScheduledSend,
  SendRequest,
} from "@avazal/chat/chat-provider";
import { InvalidSignature, Rejected } from "@avazal/chat/errors";
import { Transient } from "@avazal/google-sync/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { serverClock } from "@avazal/schema/format-date";
import { resolveAppAction } from "@avazal/slack/app-actions";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { Clock, Effect, Option, Ref } from "effect";
import { makeSandboxSurfaces } from "./chat-sandbox-surfaces";

const SANDBOX_SELF = ExternalId.make("U0SANDBOX");
const MICROS = 1_000_000;

const empty: ChangePage = { changes: [], next: Option.none() };

const unavailable = Effect.fail(
  new Rejected({ reason: "Not available in the sandbox" })
);

const plain = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

interface SandboxState {
  readonly files: ReadonlyMap<string, ChatFile>;
  readonly lastMicros: number;
  readonly scheduled: readonly ScheduledSend[];
}

const tsOf = (micros: number) =>
  ExternalId.make(
    `${Math.floor(micros / MICROS)}.${String(micros % MICROS).padStart(6, "0")}`
  );

export const makeChatSandboxProvider = Effect.gen(function* () {
  const state = yield* Ref.make<SandboxState>({
    files: new Map(),
    lastMicros: 0,
    scheduled: [],
  });
  const surfaces = yield* makeSandboxSurfaces;
  const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));
  const nextMicros = Effect.flatMap(Clock.currentTimeMillis, (millis) =>
    Ref.modify(state, (current) => {
      const micros = Math.max(millis * 1000, current.lastMicros + 1);
      return [micros, { ...current, lastMicros: micros }];
    })
  );
  const nextTs = Effect.map(nextMicros, tsOf);

  const message = (
    id: ExternalId,
    self: ExternalId,
    content: RichText,
    extra: Partial<IncomingMessage> = {}
  ): IncomingMessage => ({
    id,
    sentAt: new Date(Number(id) * 1000),
    author: { _tag: "Member", memberId: self },
    kind: "message",
    system: null,
    content,
    attachments: [],
    thread: null,
    editedAt: null,
    restricted: null,
    fileIds: [],
    ...extra,
  });

  const session = (self: ExternalId): ChatSession => {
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
            message: message(id, self, request.content, {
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
      openDm: () =>
        Effect.fail(new Rejected({ reason: "Not available in the sandbox" })),
      listChannels: () => Effect.succeed({ ...empty, memberCounts: new Map() }),
      createConversation: (request) =>
        Effect.gen(function* () {
          const at = yield* now;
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
          ? Effect.map(now, (at): readonly ChatChange[] => [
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
      edit: (conversationId, messageId, content) =>
        Effect.map(now, (editedAt): readonly ChatChange[] => [
          {
            _tag: "MessageUpserted",
            conversationId,
            message: message(messageId, self, content, { editedAt }),
          },
        ]),
      schedule: (conversationId, request) =>
        Effect.gen(function* () {
          if (request.fileIds.length > 0) {
            return yield* new Rejected({ reason: "files cannot be scheduled" });
          }
          const entry: ScheduledSend = {
            id: ExternalId.make(`Q${yield* nextMicros}`),
            conversationId,
            threadRootId: request.threadRootId ?? null,
            sendAt: request.sendAt,
            content: request.content,
          };
          yield* Ref.update(state, (current) => ({
            ...current,
            scheduled: [...current.scheduled, entry],
          }));
          return entry;
        }),
      scheduled: () =>
        Effect.map(Ref.get(state), (current) => current.scheduled),
      unschedule: (_conversationId, scheduledId) =>
        Ref.update(state, (current) => ({
          ...current,
          scheduled: current.scheduled.filter(
            (entry) => entry.id !== scheduledId
          ),
        })),
      upload: (request) =>
        Effect.gen(function* () {
          const id = ExternalId.make(`F${yield* nextMicros}`);
          const file: ChatFile = {
            id,
            name: request.name,
            title: request.title ?? request.name,
            mimeType: request.mimeType,
            fileType: request.name.split(".").at(-1) ?? null,
            mode: request.snippetType === undefined ? "hosted" : "snippet",
            size: request.bytes.byteLength,
            imageSize: null,
            access: "ok",
            deletedAt: null,
          };
          yield* Ref.update(state, (current) => ({
            ...current,
            files: new Map(current.files).set(id, file),
          }));
          return id;
        }),
    };
  };

  const provider: ChatProviderShape = {
    provider: "sandbox",
    historyThrottled: false,
    tokenless: true,
    connectionOf: () => Option.none(),
    verify: () => Effect.fail(new InvalidSignature()),
    decode: () => Effect.fail(new InvalidSignature()),
    describeWorkspace: () =>
      Effect.fail(new Transient({ reason: "the sandbox has no workspace" })),
    revoke: () => Effect.void,
    session: (_token, self) => session(self ?? SANDBOX_SELF),
    linkOut: (target) => ({
      appUrl: `https://sandbox.avazal.local/${target.workspaceExternalId}`,
      webUrl: `https://sandbox.avazal.local/${target.workspaceExternalId}`,
    }),
    act: (request) =>
      Effect.gen(function* () {
        const stamp = serverClock(yield* now);
        const resolved = resolveAppAction(request.payload, {
          actionId: request.actionId,
          actorMemberId: request.actorMemberId,
          blockId: request.blockId,
          stamp,
          value: request.value,
        });
        if (resolved._tag === "Unsupported") {
          return yield* new Rejected({ reason: resolved.reason });
        }
        return [
          {
            _tag: "MessageUpserted",
            conversationId: request.conversationId,
            message: message(
              request.messageId,
              request.actorMemberId,
              plain(resolved.text),
              {
                attachments: [
                  {
                    _tag: "ProviderBlocks",
                    provider: SLACK_PROVIDER_ID,
                    payload: resolved.blocks,
                  },
                ],
              }
            ),
          },
        ];
      }),
  };
  return provider;
});
