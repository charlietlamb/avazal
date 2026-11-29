import { ChatWorkspaces } from "@avazal/chat/repositories/sealing/sealed-tables";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatTracking,
  chatWorkspace,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { slackConversationUrl } from "@avazal/schema/refs/parsers/slack";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { DraftDmFacts } from "../../domain/assistant/draft-dm";

export const draftDmFactsOf =
  (db: typeof Database.Service, sealed: typeof SealedTables.Service) =>
  (organizationId: string, ref: MessageRef) =>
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
    });
