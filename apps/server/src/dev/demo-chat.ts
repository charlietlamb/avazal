import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatWorkspace,
  organization,
} from "@avazal/db/schema";
import { plain } from "@avazal/fixtures/chat-board-builders";
import {
  ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { DemoEventOf } from "@avazal/schema/dev/demo";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { Clock, Duration, Effect, Ref, Schedule } from "effect";
import { encodeSandboxDelivery } from "./chat-sandbox-delivery";
import { sandboxMessage, tsOf } from "./chat-sandbox-message";
import { DemoUnavailable } from "./demo-errors";
import { TEST_ORGANIZATION } from "./seed/people";
import { SANDBOX_CHAT_PROVIDER } from "./seed/sandbox-connections";

const TYPING_SECONDS = 5;
const TYPING_REFRESH = Duration.seconds(2);

interface Fired {
  readonly channel: string;
  readonly message: IncomingMessage;
}

interface Memory {
  readonly byKey: ReadonlyMap<string, string>;
  readonly latestRoot: ReadonlyMap<string, string>;
  readonly messages: ReadonlyMap<string, Fired>;
}

const EMPTY: Memory = {
  byKey: new Map(),
  latestRoot: new Map(),
  messages: new Map(),
};

type Targeted = DemoEventOf<"Reply" | "Reaction" | "Edit">;

export const makeDemoChat = Effect.gen(function* () {
  const db = yield* Database;
  const ingest = yield* ChatIngest;
  const memory = yield* Ref.make(EMPTY);
  const lastMicros = yield* Ref.make(0);

  const nextId = Effect.flatMap(Clock.currentTimeMillis, (millis) =>
    Ref.modify(lastMicros, (last) => {
      const micros = Math.max(millis * 1000, last + 1);
      return [ExternalId.make(tsOf(micros)), micros];
    })
  );

  const workspace = Effect.flatMap(
    Effect.promise(() =>
      db
        .select({
          id: chatWorkspace.id,
          externalId: chatWorkspace.externalId,
          organizationId: chatWorkspace.organizationId,
        })
        .from(chatWorkspace)
        .innerJoin(
          organization,
          eq(organization.id, chatWorkspace.organizationId)
        )
        .where(
          and(
            eq(organization.slug, TEST_ORGANIZATION.slug),
            eq(chatWorkspace.provider, SANDBOX_CHAT_PROVIDER)
          )
        )
        .limit(1)
    ),
    ([row]) =>
      row === undefined
        ? Effect.fail(
            new DemoUnavailable({ reason: "test org chat workspace missing" })
          )
        : Effect.succeed(row)
  );

  const deliver = (changes: readonly ChatChange[]) =>
    Effect.gen(function* () {
      const { externalId } = yield* workspace;
      const rawBody = yield* encodeSandboxDelivery({
        deliveryId: `demo-${yield* nextId}`,
        workspaceExternalId: ExternalId.make(externalId),
        changes,
      }).pipe(Effect.orDie);
      const received = yield* ingest
        .receive(
          SANDBOX_CHAT_PROVIDER,
          { headers: {}, rawBody },
          { trusted: true }
        )
        .pipe(
          Effect.mapError(
            (error) => new DemoUnavailable({ reason: error._tag })
          )
        );
      if (received.applied + received.enqueued === 0) {
        return yield* new DemoUnavailable({ reason: "chat delivery dropped" });
      }
    });

  const remember = (fired: Fired, key: string | undefined, root: boolean) =>
    Ref.update(memory, (current) => ({
      messages: new Map(current.messages).set(fired.message.id, fired),
      byKey:
        key === undefined
          ? current.byKey
          : new Map(current.byKey).set(key, fired.message.id),
      latestRoot: root
        ? new Map(current.latestRoot).set(fired.channel, fired.message.id)
        : current.latestRoot,
    }));

  const target = (event: Targeted) =>
    Effect.flatMap(Ref.get(memory), (current) => {
      const id =
        event.to === undefined
          ? current.latestRoot.get(event.channel)
          : current.byKey.get(event.to);
      const fired = id === undefined ? undefined : current.messages.get(id);
      return fired === undefined
        ? Effect.fail(
            new DemoUnavailable({
              reason: `No demo message to target in ${event.channel} yet. Fire a message there first.`,
            })
          )
        : Effect.succeed(fired);
    });

  const message = (event: DemoEventOf<"Message">) =>
    Effect.gen(function* () {
      const id = yield* nextId;
      const fired = {
        channel: event.channel,
        message: sandboxMessage(
          id,
          ExternalId.make(event.author),
          plain(event.text)
        ),
      };
      yield* deliver([
        {
          _tag: "MessageUpserted",
          conversationId: ExternalId.make(event.channel),
          message: fired.message,
        },
      ]);
      yield* remember(fired, event.key, true);
    });

  const reply = (event: DemoEventOf<"Reply">) =>
    Effect.gen(function* () {
      const root = yield* target(event);
      const id = yield* nextId;
      const author = ExternalId.make(event.author);
      const thread = root.message.thread;
      const summary = {
        rootId: root.message.id,
        replyCount: (thread?.replyCount ?? 0) + 1,
        replyMemberIds: [
          ...new Set([...(thread?.replyMemberIds ?? []), author]),
        ],
        latestReplyAt: new Date(Number(id) * 1000),
        broadcast: false,
        locked: false,
      };
      const updatedRoot = { ...root.message, thread: summary };
      const replied = sandboxMessage(id, author, plain(event.text), {
        thread: {
          ...summary,
          replyCount: 0,
          replyMemberIds: [],
          latestReplyAt: null,
        },
      });
      const conversationId = ExternalId.make(root.channel);
      yield* deliver([
        { _tag: "MessageUpserted", conversationId, message: replied },
        { _tag: "MessageUpserted", conversationId, message: updatedRoot },
      ]);
      yield* remember(
        { channel: root.channel, message: updatedRoot },
        undefined,
        false
      );
      yield* remember(
        { channel: root.channel, message: replied },
        event.key,
        false
      );
    });

  const seededRoot = (channel: string) =>
    Effect.gen(function* () {
      const space = yield* workspace;
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMessage.conversationId)
          )
          .where(
            and(
              eq(chatConversation.workspaceId, space.id),
              eq(chatConversation.externalId, channel),
              isNull(chatMessage.deletedAt),
              or(
                isNull(chatMessage.threadRootId),
                eq(chatMessage.threadRootId, chatMessage.externalId)
              )
            )
          )
          .orderBy(desc(chatMessage.sentAt))
          .limit(1)
      );
      return row === undefined
        ? yield* new DemoUnavailable({
            reason: `No message to react to in ${channel}.`,
          })
        : ExternalId.make(row.id);
    });

  const reactionTarget = (event: DemoEventOf<"Reaction">) =>
    target(event).pipe(
      Effect.map((fired) => ({
        channel: fired.channel,
        messageId: fired.message.id,
      })),
      Effect.catchTag("DemoUnavailable", (error) =>
        event.to === undefined
          ? Effect.map(seededRoot(event.channel), (messageId) => ({
              channel: event.channel,
              messageId,
            }))
          : Effect.fail(error)
      )
    );

  const react = (event: DemoEventOf<"Reaction">) =>
    Effect.gen(function* () {
      const { channel, messageId } = yield* reactionTarget(event);
      yield* deliver([
        {
          _tag: "ReactionAdded",
          conversationId: ExternalId.make(channel),
          messageId,
          emoji: event.emoji,
          memberId: ExternalId.make(event.author),
          at: new Date(yield* Clock.currentTimeMillis),
        },
      ]);
    });

  const edit = (event: DemoEventOf<"Edit">) =>
    Effect.gen(function* () {
      const fired = yield* target(event);
      const edited = {
        ...fired.message,
        content: plain(event.text),
        editedAt: new Date(yield* Clock.currentTimeMillis),
      };
      yield* deliver([
        {
          _tag: "MessageUpserted",
          conversationId: ExternalId.make(fired.channel),
          message: edited,
        },
      ]);
      yield* remember(
        { channel: fired.channel, message: edited },
        undefined,
        false
      );
    });

  const typing = (event: DemoEventOf<"Typing">) =>
    Effect.gen(function* () {
      const space = yield* workspace;
      const [conversation] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, space.id),
              eq(chatConversation.externalId, event.channel)
            )
          )
          .limit(1)
      );
      if (conversation === undefined) {
        return yield* new DemoUnavailable({
          reason: `unknown channel ${event.channel}`,
        });
      }
      const signal = Effect.promise(() =>
        notifyRealtime(db, space.organizationId, {
          _tag: "Typing",
          workspaceId: toWorkspaceId(space.id),
          conversationId: toConversationId(conversation.id),
          memberId: ExternalId.make(event.author),
        })
      );
      const seconds = event.seconds ?? TYPING_SECONDS;
      yield* Effect.forkDaemon(
        signal.pipe(
          Effect.repeat(
            Schedule.spaced(TYPING_REFRESH).pipe(
              Schedule.upTo(Duration.seconds(seconds - 1))
            )
          )
        )
      );
    });

  return {
    message,
    reply,
    react,
    edit,
    typing,
  };
});
