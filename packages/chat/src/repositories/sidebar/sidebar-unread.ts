import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMention,
  chatMessage,
} from "@avazal/db/schema";
import { inArray, sql } from "drizzle-orm";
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
      and ${chatMessage.sentAt} > ${readUntil}
      and ${chatMessage.authorExternalId} is distinct from ${viewer.memberId}
      and ${said}
      and ${extra}
    limit ${UNREAD_CAP}
  ) capped
)`;

export const activeAtOf = (viewer: { readonly memberId: string }) =>
  sql<Date | null>`(
    select max(${chatMessage.sentAt}) from ${chatMessage}
    where ${visibleInStream}
      and (${said} or (${chatMessage.systemKind} = 'joined' and ${chatMessage.authorExternalId} = ${viewer.memberId}))
  )`.mapWith(chatMessage.sentAt);

export const mentionedIn = (targets: readonly string[]) =>
  sql`exists (
    select 1 from ${chatMention}
    where ${chatMention.conversationId} = ${chatMessage.conversationId}
      and ${chatMention.messageId} = ${chatMessage.externalId}
      and ${inArray(chatMention.target, [...targets])}
  )`;
