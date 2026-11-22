import type { ChatChange } from "@avazal/chat/domain/changes";
import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { plain } from "@avazal/fixtures/chat-board-builders";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import { FIXTURE_IMAGE } from "@avazal/fixtures/fixture-image";
import {
  ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { DemoArgs, DemoEvent } from "@avazal/schema/dev/demo-triggers";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { Clock, Duration, Effect, Ref, Schedule } from "effect";
import { encodeSandboxDelivery } from "../chat-sandbox-delivery";
import { sandboxMessage, sandboxNow, tsOf } from "../chat-sandbox-message";
import { SANDBOX_CHAT_PROVIDER } from "../seed/sandbox-connections";
import { sandboxMailbox } from "./demo-mail";
import { DemoTriggerFailed, required } from "./demo-trigger-error";

const TYPING_EVERY = Duration.seconds(3);
const DEFAULT_TYPING_SECONDS = 4;
const FAKE_FILE_BYTES = 412_880;

type ChatEvent = Exclude<DemoEvent, "email">;

const failed = (reason: string) => new DemoTriggerFailed({ reason });

export const makeDemoChat = Effect.gen(function* () {
  const db = yield* Database;
  const ingest = yield* ChatIngest;
  const lastMicros = yield* Ref.make(0);

  const nextId = Effect.flatMap(Clock.currentTimeMillis, (millis) =>
    Ref.modify(lastMicros, (last) => {
      const micros = Math.max(millis * 1000, last + 1);
      return [tsOf(micros), micros];
    })
  );

  const workspace = Effect.gen(function* () {
    const { organizationId } = yield* sandboxMailbox;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id, externalId: chatWorkspace.externalId })
        .from(chatWorkspace)
        .where(
          and(
            eq(chatWorkspace.organizationId, organizationId),
            eq(chatWorkspace.provider, SANDBOX_CHAT_PROVIDER)
          )
        )
    );
    if (row === undefined) {
      return yield* failed("the test org has no sandbox Slack workspace");
    }
    return { ...row, organizationId };
  });

  const board = Effect.map(sandboxNow, chatBoard);

  const memberOf = (name: string) =>
    Effect.flatMap(board, ({ members }) => {
      const member = members.find(
        (candidate) => candidate.name === name || candidate.displayName === name
      );
      return member === undefined
        ? Effect.fail(failed(`no Slack member named "${name}"`))
        : Effect.succeed(member.externalId);
    });

  const conversationOf = (channel: string) =>
    Effect.gen(function* () {
      const { conversations } = yield* board;
      if (channel.startsWith("#")) {
        const found = conversations.find(
          ({ fields }) => fields.name === channel.slice(1)
        );
        return found === undefined
          ? yield* failed(`no channel ${channel}`)
          : found.fields.externalId;
      }
      const memberId = yield* memberOf(channel);
      const found = conversations.find(
        ({ fields }) => fields.kind === "dm" && fields.dmMemberId === memberId
      );
      return found === undefined
        ? yield* failed(`no DM with ${channel}`)
        : found.fields.externalId;
    });

  const stored = (workspaceId: string, conversationId: ExternalId) =>
    Effect.gen(function* () {
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              eq(chatConversation.externalId, conversationId)
            )
          )
      );
      return row === undefined
        ? yield* failed(`conversation ${conversationId} is not synced`)
        : row.id;
    });

  const latestTopLevel = (
    workspaceId: string,
    conversationId: ExternalId,
    authorId?: ExternalId
  ) =>
    Effect.gen(function* () {
      const internalId = yield* stored(workspaceId, conversationId);
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, internalId),
              eq(chatMessage.kind, "message"),
              isNull(chatMessage.deletedAt),
              or(
                isNull(chatMessage.threadRootId),
                eq(chatMessage.threadRootId, chatMessage.externalId)
              ),
              authorId === undefined
                ? undefined
                : eq(chatMessage.authorExternalId, authorId)
            )
          )
          .orderBy(desc(chatMessage.sentAt))
          .limit(1)
      );
      return row === undefined
        ? yield* failed(`no message to target in ${conversationId}`)
        : ExternalId.make(row.id);
    });

  const deliver = (
    target: { readonly externalId: string },
    changes: readonly ChatChange[]
  ) =>
    Effect.gen(function* () {
      const deliveryId = `demo-${yield* nextId}`;
      const rawBody = yield* encodeSandboxDelivery({
        deliveryId,
        workspaceExternalId: ExternalId.make(target.externalId),
        changes,
      }).pipe(Effect.orDie);
      const received = yield* ingest
        .receive(
          SANDBOX_CHAT_PROVIDER,
          { headers: {}, rawBody },
          { trusted: true }
        )
        .pipe(Effect.mapError((error) => failed(String(error))));
      if (received.applied + received.enqueued === 0) {
        return yield* failed("the sandbox workspace did not take the delivery");
      }
    });

  const post = (
    args: DemoArgs,
    channel: string,
    thread: (
      workspaceId: string,
      conversationId: ExternalId
    ) => Effect.Effect<ExternalId | undefined, DemoTriggerFailed>
  ) =>
    Effect.gen(function* () {
      const target = yield* workspace;
      const text = yield* required(args, "text");
      const memberId = yield* memberOf(yield* required(args, "from"));
      const conversationId = yield* conversationOf(channel);
      const rootId = yield* thread(target.id, conversationId);
      const id = yield* nextId;
      yield* deliver(target, [
        {
          _tag: "MessageUpserted",
          conversationId,
          message: sandboxMessage(id, memberId, plain(text), {
            thread:
              rootId === undefined
                ? null
                : {
                    rootId,
                    replyCount: 0,
                    replyMemberIds: [],
                    latestReplyAt: null,
                    broadcast: false,
                    locked: false,
                  },
          }),
        },
      ]);
    });

  const topLevel = () => Effect.succeed(undefined);

  const message = (args: DemoArgs) =>
    Effect.flatMap(required(args, "channel"), (channel) =>
      post(args, channel, topLevel)
    );

  const reply = (args: DemoArgs) =>
    Effect.flatMap(required(args, "channel"), (channel) =>
      post(args, channel, (workspaceId, conversationId) =>
        args.thread === undefined
          ? latestTopLevel(workspaceId, conversationId)
          : Effect.succeed(ExternalId.make(args.thread))
      )
    );

  const dm = (args: DemoArgs) =>
    Effect.flatMap(required(args, "from"), (from) =>
      post(args, from, topLevel)
    );

  const reaction = (args: DemoArgs) =>
    Effect.gen(function* () {
      const target = yield* workspace;
      const emoji = yield* required(args, "emoji");
      const memberId = yield* memberOf(yield* required(args, "from"));
      const conversationId = yield* conversationOf(
        yield* required(args, "channel")
      );
      const messageId = yield* latestTopLevel(target.id, conversationId);
      yield* deliver(target, [
        { _tag: "ReactionAdded", conversationId, messageId, emoji, memberId },
      ]);
    });

  const edit = (args: DemoArgs) =>
    Effect.gen(function* () {
      const target = yield* workspace;
      const text = yield* required(args, "text");
      const memberId = yield* memberOf(yield* required(args, "from"));
      const conversationId = yield* conversationOf(
        yield* required(args, "channel")
      );
      const messageId = yield* latestTopLevel(
        target.id,
        conversationId,
        memberId
      );
      yield* deliver(target, [
        {
          _tag: "MessageUpserted",
          conversationId,
          message: sandboxMessage(messageId, memberId, plain(text), {
            editedAt: yield* sandboxNow,
          }),
        },
      ]);
    });

  const file = (args: DemoArgs) =>
    Effect.gen(function* () {
      const target = yield* workspace;
      const name = yield* required(args, "name");
      const memberId = yield* memberOf(yield* required(args, "from"));
      const conversationId = yield* conversationOf(
        yield* required(args, "channel")
      );
      const id = yield* nextId;
      const fileId = ExternalId.make(`F0DEMO${id.replace(".", "")}`);
      yield* deliver(target, [
        {
          _tag: "FileUpserted",
          file: {
            id: fileId,
            name,
            title: name,
            mimeType: FIXTURE_IMAGE.mimeType,
            fileType: "png",
            mode: "hosted",
            size: FAKE_FILE_BYTES,
            imageSize: FIXTURE_IMAGE.size,
            access: "ok",
            deletedAt: null,
          },
          source: { url: null, thumbUrl: null },
        },
        {
          _tag: "MessageUpserted",
          conversationId,
          message: sandboxMessage(id, memberId, plain(args.text ?? ""), {
            fileIds: [fileId],
          }),
        },
      ]);
    });

  const typing = (args: DemoArgs) =>
    Effect.gen(function* () {
      const target = yield* workspace;
      const memberId = yield* memberOf(yield* required(args, "from"));
      const conversationId = yield* conversationOf(
        yield* required(args, "channel")
      );
      const internalId = yield* stored(target.id, conversationId);
      const seconds = Number(args.seconds ?? DEFAULT_TYPING_SECONDS);
      const beats = Math.max(
        1,
        Math.ceil((seconds * 1000) / Duration.toMillis(TYPING_EVERY))
      );
      yield* Effect.promise(() =>
        notifyRealtime(db, target.organizationId, {
          _tag: "Typing",
          workspaceId: toWorkspaceId(target.id),
          conversationId: toConversationId(internalId),
          memberId,
        })
      ).pipe(
        Effect.repeat(
          Schedule.addDelay(Schedule.recurs(beats - 1), () => TYPING_EVERY)
        ),
        Effect.forkDaemon
      );
    });

  const handlers: Readonly<
    Record<
      ChatEvent,
      (args: DemoArgs) => Effect.Effect<void, DemoTriggerFailed, Database>
    >
  > = { message, reply, dm, reaction, typing, edit, file };

  return (event: ChatEvent, args: DemoArgs) =>
    Effect.as(handlers[event](args), describe(event, args));
});

const placeOf = (channel: string | undefined) => {
  if (channel === undefined) {
    return "";
  }
  return channel.startsWith("#") ? `in ${channel}` : "in a DM";
};

const describe = (event: ChatEvent, args: DemoArgs) =>
  [event, args.from, placeOf(args.channel)]
    .filter((part) => part !== undefined && part !== "")
    .join(" ");
