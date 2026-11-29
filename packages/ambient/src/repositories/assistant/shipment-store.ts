import { ChatWorkspaces } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMessage,
  chatTracking,
  chatWorkspace,
  member as memberTable,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toAccountId,
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { MemberId } from "@avazal/schema/principal";
import { slackConversationUrl } from "@avazal/schema/refs/parsers/slack";
import { and, eq, ne } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Match, Option } from "effect";
import type { DraftDmFacts } from "../../domain/assistant/draft-dm";

export interface DraftPlace {
  readonly accountId: ChatAccountId;
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId;
  readonly userId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface ShipmentStoreShape {
  readonly asks: (
    organizationId: string,
    shipment: Shipment
  ) => Effect.Effect<readonly MessageRef[]>;
  readonly dmFacts: (
    organizationId: string,
    ref: MessageRef
  ) => Effect.Effect<Option.Option<DraftDmFacts>>;
  readonly draftPlace: (
    organizationId: string,
    ref: MessageRef,
    owner: MemberId
  ) => Effect.Effect<Option.Option<DraftPlace>>;
}

export class ShipmentStore extends Context.Tag("@avazal/ambient/ShipmentStore")<
  ShipmentStore,
  ShipmentStoreShape
>() {}

const shipped = Match.type<Shipment>().pipe(
  Match.tag("PullMerged", ({ repo, number }) =>
    and(eq(chatTracking.repo, repo), eq(chatTracking.pullRequestNumber, number))
  ),
  Match.tag("IssueClosed", ({ issueId }) =>
    eq(chatTracking.linearIssueId, issueId)
  ),
  Match.exhaustive
);

export const ShipmentStoreLive = Layer.effect(
  ShipmentStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const asks = (organizationId: string, shipment: Shipment) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatTracking.conversationId,
            messageId: chatTracking.messageId,
          })
          .from(chatTracking)
          .where(
            and(
              eq(chatTracking.organizationId, organizationId),
              ne(chatTracking.state, "done"),
              shipped(shipment)
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.map(
            (row): MessageRef => ({
              source: "chat",
              conversationId: row.conversationId,
              id: row.messageId,
            })
          )
        ),
        Effect.withSpan("ShipmentStore.asks")
      );

    const draftPlace = (
      organizationId: string,
      ref: MessageRef,
      owner: MemberId
    ) =>
      Effect.promise(() =>
        db
          .select({
            accountId: chatAccount.id,
            userId: chatAccount.userId,
            workspaceId: chatConversation.workspaceId,
            threadRootId: chatMessage.threadRootId,
          })
          .from(chatMessage)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMessage.conversationId)
          )
          .innerJoin(
            memberTable,
            and(
              eq(memberTable.organizationId, chatMessage.organizationId),
              eq(memberTable.id, owner)
            )
          )
          .innerJoin(
            chatAccount,
            and(
              eq(chatAccount.userId, memberTable.userId),
              eq(chatAccount.organizationId, chatMessage.organizationId),
              eq(chatAccount.workspaceId, chatConversation.workspaceId)
            )
          )
          .where(
            and(
              eq(chatMessage.organizationId, organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.externalId, ref.id)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) =>
          Option.map(
            Arr.head(rows),
            (row): DraftPlace => ({
              accountId: toAccountId(row.accountId),
              conversationId: toConversationId(ref.conversationId),
              threadRootId: toExternalId(row.threadRootId ?? ref.id),
              userId: row.userId,
              workspaceId: toWorkspaceId(row.workspaceId),
            })
          )
        ),
        Effect.withSpan("ShipmentStore.draftPlace")
      );

    const dmFacts = (organizationId: string, ref: MessageRef) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              channel: chatConversation.externalId,
              provider: chatWorkspace.provider,
              workspace: {
                id: chatWorkspace.id,
                name: chatWorkspace.name,
                domain: chatWorkspace.domain,
                iconUrl: chatWorkspace.iconUrl,
              },
            })
            .from(chatTracking)
            .innerJoin(
              chatConversation,
              eq(chatConversation.id, chatTracking.conversationId)
            )
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatConversation.workspaceId)
            )
            .where(
              and(
                eq(chatTracking.organizationId, organizationId),
                eq(chatTracking.conversationId, ref.conversationId),
                eq(chatTracking.messageId, ref.id)
              )
            )
            .limit(1)
        );
        const [row] = rows;
        if (row === undefined) {
          return Option.none<DraftDmFacts>();
        }
        const [workspace] = yield* sealed.open(ChatWorkspaces, [row.workspace]);
        const domain = row.provider === "slack" ? workspace?.domain : null;
        return Option.some<DraftDmFacts>({
          channel: row.channel,
          permalink:
            domain === null || domain === undefined
              ? undefined
              : slackConversationUrl(domain, row.channel, ref.id),
        });
      }).pipe(Effect.withSpan("ShipmentStore.dmFacts"));

    return ShipmentStore.of({ asks, draftPlace, dmFacts });
  })
);
