import {
  type ChatAuthor,
  type ChatPlace,
  isDirectKind,
} from "@avazal/ambient/domain/triggers/facts";
import { authorKindOf, MACHINE_KINDS } from "@avazal/chat/domain/rosters";
import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatBotGrant,
  chatConversation,
  chatMember,
  chatMessage,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import { linkUrls, plainText } from "@avazal/schema/chat/messages/rich-text";
import { and, arrayContains, eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import type { ClassifyChatJob } from "../../domain/jobs";

export interface ChatArrival {
  readonly author: ChatAuthor;
  readonly edited: boolean;
  readonly ownApp: boolean;
  readonly place: ChatPlace & { readonly kind: string };
  readonly sentAt: Date;
  readonly text: string;
  readonly threadId: string;
  readonly urls: readonly string[];
}

export const isOwnApp = (row: {
  readonly appExternalId: string | null;
  readonly authorExternalId: string | null;
  readonly botUserId: string | null;
  readonly memberKind: string | null;
  readonly ownAppId: string | null;
}) => {
  if (row.appExternalId === null) {
    return false;
  }
  if (row.ownAppId !== null) {
    return row.appExternalId === row.ownAppId;
  }
  return (
    row.authorExternalId === row.botUserId ||
    (row.memberKind !== null && !MACHINE_KINDS.includes(row.memberKind))
  );
};

export interface ChatArrivalsShape {
  readonly load: (
    job: ClassifyChatJob
  ) => Effect.Effect<Option.Option<ChatArrival>>;
}

export class ChatArrivals extends Context.Tag("@avazal/ai/ChatArrivals")<
  ChatArrivals,
  ChatArrivalsShape
>() {}

export const ChatArrivalsLive = Layer.effect(
  ChatArrivals,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const groupsOf = (workspaceId: string, memberId: string | null) =>
      memberId === null
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select({ id: chatUsergroup.externalId })
              .from(chatUsergroup)
              .where(
                and(
                  eq(chatUsergroup.workspaceId, workspaceId),
                  eq(chatUsergroup.disabled, false),
                  arrayContains(chatUsergroup.memberExternalIds, [memberId])
                )
              )
          ).pipe(Effect.map((rows) => rows.map(({ id }) => id)));

    const load = (job: ClassifyChatJob) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              conversationId: chatMessage.conversationId,
              externalId: chatMessage.externalId,
              workspaceId: chatMessage.workspaceId,
              content: chatMessage.content,
              sentAt: chatMessage.sentAt,
              editedAt: chatMessage.editedAt,
              deletedAt: chatMessage.deletedAt,
              threadRootId: chatMessage.threadRootId,
              authorExternalId: chatMessage.authorExternalId,
              appExternalId: chatMessage.appExternalId,
              kind: chatConversation.kind,
              shared: chatConversation.shared,
              homeOrg: chatWorkspace.externalId,
              ownAppId: chatWorkspace.ownAppId,
              botUserId: chatBotGrant.botUserId,
              memberKind: chatMember.kind,
              orgExternalId: chatMember.orgExternalId,
              isGuest: chatMember.isGuest,
            })
            .from(chatMessage)
            .innerJoin(
              chatConversation,
              eq(chatConversation.id, chatMessage.conversationId)
            )
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatMessage.workspaceId)
            )
            .leftJoin(
              chatBotGrant,
              eq(chatBotGrant.workspaceId, chatMessage.workspaceId)
            )
            .leftJoin(
              chatMember,
              and(
                eq(chatMember.workspaceId, chatMessage.workspaceId),
                eq(chatMember.externalId, chatMessage.authorExternalId)
              )
            )
            .where(
              and(
                eq(chatMessage.organizationId, job.organizationId),
                eq(chatMessage.conversationId, job.conversationId),
                eq(chatMessage.externalId, job.messageId)
              )
            )
            .limit(1)
        );
        const row = Arr.head(yield* sealed.open(ChatMessages, rows));
        if (Option.isNone(row) || row.value.deletedAt !== null) {
          return Option.none();
        }
        const found = row.value;

        const memberId = found.authorExternalId;
        return Option.some<ChatArrival>({
          text: plainText(found.content).trim(),
          urls: linkUrls(found.content),
          sentAt: found.sentAt,
          edited: found.editedAt !== null,
          threadId: found.threadRootId ?? found.externalId,
          ownApp: isOwnApp(found),
          place: {
            conversationId: found.conversationId,
            kind: found.kind,
            direct: isDirectKind(found.kind),
            shared: found.shared !== "none",
          },
          author: {
            memberId,
            kind: authorKindOf(found),
            orgId: found.orgExternalId,
            groupIds: yield* groupsOf(found.workspaceId, memberId),
          },
        });
      }).pipe(
        Effect.withSpan("ChatArrivals.load"),
        Effect.annotateLogs({
          conversationId: job.conversationId,
          messageId: job.messageId,
        })
      );

    return ChatArrivals.of({ load });
  })
);
