import {
  ChatMembers,
  ChatMessages,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatMember, chatMessage, chatWorkspace } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { and, eq, inArray } from "drizzle-orm";
import { type Context, Effect } from "effect";
import { authorKindOf, type ChatAuthorKind } from "../../domain/triggers/facts";

export interface OwedDetail {
  readonly author: {
    readonly kind: ChatAuthorKind;
    readonly name: string;
  };
  readonly preview: string;
}

const PREVIEW_MAX = 280;

const keyOf = (ref: MessageRef) => `${ref.conversationId}:${ref.id}`;

export const owedDetails = (
  db: Context.Tag.Service<typeof Database>,
  sealed: Context.Tag.Service<typeof SealedTables>,
  viewer: Member,
  refs: readonly MessageRef[]
) =>
  Effect.gen(function* () {
    if (refs.length === 0) {
      return new Map<string, OwedDetail>();
    }
    const wanted = new Set(refs.map(keyOf));
    const messages = (yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatMessage.conversationId,
          externalId: chatMessage.externalId,
          workspaceId: chatMessage.workspaceId,
          content: chatMessage.content,
          authorExternalId: chatMessage.authorExternalId,
          appExternalId: chatMessage.appExternalId,
          appProfile: chatMessage.appProfile,
          homeOrg: chatWorkspace.externalId,
        })
        .from(chatMessage)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatMessage.workspaceId))
        .where(
          and(
            eq(chatMessage.organizationId, viewer.organizationId),
            inArray(chatMessage.conversationId, [
              ...new Set(refs.map((ref) => ref.conversationId)),
            ]),
            inArray(chatMessage.externalId, [
              ...new Set(refs.map((ref) => ref.id)),
            ])
          )
        )
    )).filter((row) => wanted.has(`${row.conversationId}:${row.externalId}`));
    const opened = yield* sealed.open(ChatMessages, messages);
    const authors = yield* Effect.promise(() =>
      db
        .select({
          workspaceId: chatMember.workspaceId,
          externalId: chatMember.externalId,
          name: chatMember.name,
          kind: chatMember.kind,
          orgExternalId: chatMember.orgExternalId,
          isGuest: chatMember.isGuest,
        })
        .from(chatMember)
        .where(
          and(
            inArray(chatMember.workspaceId, [
              ...new Set(messages.map(({ workspaceId }) => workspaceId)),
            ]),
            inArray(chatMember.externalId, [
              ...new Set(
                messages.flatMap(({ authorExternalId }) =>
                  authorExternalId === null ? [] : [authorExternalId]
                )
              ),
            ])
          )
        )
    );
    const people = new Map(
      (yield* sealed.open(ChatMembers, authors)).map((row) => [
        `${row.workspaceId}:${row.externalId}`,
        row,
      ])
    );
    return new Map(
      opened.map((row): [string, OwedDetail] => {
        const author = people.get(
          `${row.workspaceId}:${row.authorExternalId ?? ""}`
        );
        return [
          `${row.conversationId}:${row.externalId}`,
          {
            preview: plainText(row.content).trim().slice(0, PREVIEW_MAX),
            author: {
              name: author?.name ?? row.appProfile?.name ?? "Someone",
              kind: authorKindOf({
                ...row,
                memberKind: author?.kind ?? null,
                orgExternalId: author?.orgExternalId ?? null,
                isGuest: author?.isGuest ?? null,
              }),
            },
          },
        ];
      })
    );
  });
