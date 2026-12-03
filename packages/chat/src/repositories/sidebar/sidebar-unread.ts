import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMention,
  chatMessage,
} from "@avazal/db/schema";
import { inArray, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import type { Db } from "../db/tx";
import { showsInChannelSql } from "../messages/message-visibility";

const UNREAD_CAP = 100;

const readUntil = sql`coalesce(
  ${chatMembership.lastReadAt},
  (select ${chatAccount.createdAt} from ${chatAccount} where ${chatAccount.id} = ${chatMembership.accountId})
)`;

const visibleInStream = sql`${chatMessage.conversationId} = ${chatConversation.id}
  and ${chatMessage.deletedAt} is null
  and ${showsInChannelSql}`;

/* Slack counts neither joins nor leaves as unread or as channel activity; the web's new-messages line skips every system message too. */
const said = sql`${chatMessage.kind} <> 'system'`;

export const unreadOf = (
  viewer: { readonly memberId: string },
  extra = sql`true`
) => sql<number>`(
  select count(*)::int from (
    select 1 from ${chatMessage}
    where ${visibleInStream}
      and (${chatMessage.sentAt}, ${chatMessage.externalId}) >
        (${readUntil}, coalesce(${chatMembership.lastReadMessageId}, ''))
      and (${chatMembership.lastReadAt} is not null or ${chatMessage.sentAt} > ${readUntil})
      and ${chatMessage.authorExternalId} is distinct from ${viewer.memberId}
      and ${said}
      and ${extra}
    limit ${UNREAD_CAP}
  ) capped
)`;

export const activeOf = (db: Db, viewer: { readonly memberId: string }) =>
  db
    .select({
      at: sql<Date | null>`max(${chatMessage.sentAt})`
        .mapWith(chatMessage.sentAt)
        .as("active_at"),
    })
    .from(chatMessage)
    .where(
      sql`${visibleInStream}
      and (${said} or (${chatMessage.systemKind} = 'joined' and ${chatMessage.authorExternalId} = ${viewer.memberId}))`
    )
    .as("active");

export const sinceRead = (activeAt: SQLWrapper, count: SQL) =>
  sql<number>`case when ${activeAt} >= ${readUntil} then ${count} else 0 end`;

export const mentionedIn = (targets: readonly string[]) =>
  sql`exists (
    select 1 from ${chatMention}
    where ${chatMention.conversationId} = ${chatMessage.conversationId}
      and ${chatMention.messageId} = ${chatMessage.externalId}
      and ${inArray(chatMention.target, [...targets])}
  )`;
