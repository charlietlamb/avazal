import type {
  ChatAuthor,
  ChatPlace,
} from "@avazal/ambient/domain/triggers/facts";
import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMessage,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { and, arrayContains, eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import type { ClassifyChatJob } from "../../domain/jobs";

export type ChatAuthorKind = "teammate" | "external" | "guest" | "app";

export interface ChatArrival {
  readonly author: ChatAuthor;
  readonly authorKind: ChatAuthorKind;
  readonly edited: boolean;
  readonly place: ChatPlace & { readonly kind: string };
  readonly sentAt: Date;
  readonly text: string;
  readonly threadId: string;
}

export interface ChatArrivalsShape {
  readonly load: (
    job: ClassifyChatJob
  ) => Effect.Effect<Option.Option<ChatArrival>>;
}

export class ChatArrivals extends Context.Tag("@avazal/ai/ChatArrivals")<
  ChatArrivals,
  ChatArrivalsShape
>() {}

const DIRECT_KINDS: readonly string[] = ["dm", "group", "self"];
const MACHINE_KINDS: readonly string[] = ["bot", "app", "system"];

interface AuthorRow {
  readonly appExternalId: string | null;
  readonly authorExternalId: string | null;
  readonly homeOrg: string;
  readonly isGuest: boolean | null;
  readonly memberKind: string | null;
  readonly orgExternalId: string | null;
}

const authorKindOf = (row: AuthorRow): ChatAuthorKind => {
  if (
    row.appExternalId !== null ||
    row.authorExternalId === null ||
    MACHINE_KINDS.includes(row.memberKind ?? "")
  ) {
    return "app";
  }
  if (row.isGuest === true) {
    return "guest";
  }
  return row.orgExternalId !== null && row.orgExternalId !== row.homeOrg
    ? "external"
    : "teammate";
};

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
        const authorKind = authorKindOf(found);
        const memberId = authorKind === "app" ? null : found.authorExternalId;
        return Option.some<ChatArrival>({
          text: plainText(found.content).trim(),
          sentAt: found.sentAt,
          edited: found.editedAt !== null,
          threadId: found.threadRootId ?? found.externalId,
          authorKind,
          place: {
            conversationId: found.conversationId,
            kind: found.kind,
            direct: DIRECT_KINDS.includes(found.kind),
            shared: found.shared !== "none",
          },
          author: {
            memberId,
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
