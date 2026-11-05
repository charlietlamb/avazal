import {
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import { sql } from "drizzle-orm";

const UNREAD_CAP = 100;

const visibleInStream = sql`${chatMessage.conversationId} = ${chatConversation.id}
  and ${chatMessage.deletedAt} is null
  and (${chatMessage.threadRootId} is null or ${chatMessage.threadRootId} = ${chatMessage.externalId} or ${chatMessage.isBroadcast})`;

/* Slack counts neither joins nor leaves as unread or as channel activity; the web's new-messages line skips every system message too. */
const said = sql`${chatMessage.kind} <> 'system'`;

export const unreadOf = (
  viewer: { readonly memberId: string },
  extra = sql`true`
) => sql<number>`(
  select count(*)::int from (
    select 1 from ${chatMessage}
    where ${visibleInStream}
      and ${chatMessage.sentAt} > coalesce(${chatMembership.lastReadAt}, '-infinity'::timestamptz)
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
    select 1 from chat_mentions mn
    where mn.conversation_id = ${chatMessage.conversationId}
      and mn.message_id = ${chatMessage.externalId}
      and mn.target in (${sql.join(
        targets.map((target) => sql`${target}`),
        sql`, `
      )})
  )`;
