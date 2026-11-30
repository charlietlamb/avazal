import { authorKindOf, type ChatAuthorKind } from "@avazal/chat/domain/rosters";
import {
  ChatMembers,
  ChatMessages,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { ConversationKind } from "@avazal/schema/chat/chat";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { slackConversationUrl } from "@avazal/schema/refs/parsers/slack";
import { and, eq, inArray } from "drizzle-orm";
import { type Context, Effect, Option, Schema } from "effect";
import { orgKey, owedPlaces } from "./owed-places";

export interface OwedDetail {
  readonly author: {
    readonly kind: ChatAuthorKind;
    readonly name: string;
    readonly workspace: string | undefined;
  };
  readonly conversationKind: ConversationKind | undefined;
  readonly permalink: string | undefined;
  readonly preview: string;
}

const PREVIEW_MAX = 280;

const kindOf = Schema.decodeUnknownOption(ConversationKind);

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
          conversationExternalId: chatConversation.externalId,
          conversationKind: chatConversation.kind,
        })
        .from(chatMessage)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatMessage.workspaceId))
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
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
    const places = yield* owedPlaces(
      db,
      sealed,
      [...new Set(messages.map(({ workspaceId }) => workspaceId))],
      [
        ...new Set(
          authors.flatMap(({ orgExternalId }) =>
            orgExternalId === null ? [] : [orgExternalId]
          )
        ),
      ]
    );
    return new Map(
      opened.map((row): [string, OwedDetail] => {
        const author = people.get(
          `${row.workspaceId}:${row.authorExternalId ?? ""}`
        );
        const kind = authorKindOf({
          ...row,
          memberKind: author?.kind ?? null,
          orgExternalId: author?.orgExternalId ?? null,
          isGuest: author?.isGuest ?? null,
        });
        const domain = places.domains.get(row.workspaceId);
        return [
          `${row.conversationId}:${row.externalId}`,
          {
            preview: plainText(row.content).trim().slice(0, PREVIEW_MAX),
            author: {
              name: author?.name ?? row.appProfile?.name ?? "Someone",
              kind,
              workspace:
                kind === "external" && author?.orgExternalId
                  ? places.orgNames.get(
                      orgKey(row.workspaceId, author.orgExternalId)
                    )
                  : undefined,
            },
            conversationKind: Option.getOrUndefined(
              kindOf(row.conversationKind)
            ),
            permalink:
              domain === undefined
                ? undefined
                : slackConversationUrl(
                    domain,
                    row.conversationExternalId,
                    row.externalId
                  ),
          },
        ];
      })
    );
  });
