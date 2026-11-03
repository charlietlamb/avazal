import {
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import { sql } from "drizzle-orm";

const UNREAD_CAP = 100;

export const unreadOf = (
  viewer: { readonly memberId: string },
  extra = sql`true`
) => sql<number>`(
  select count(*)::int from (
    select 1 from ${chatMessage}
    where ${chatMessage.conversationId} = ${chatConversation.id}
      and ${chatMessage.sentAt} > coalesce(${chatMembership.lastReadAt}, '-infinity'::timestamptz)
      and ${chatMessage.authorExternalId} is distinct from ${viewer.memberId}
      and ${chatMessage.deletedAt} is null
      and (${chatMessage.threadRootId} is null or ${chatMessage.threadRootId} = ${chatMessage.externalId} or ${chatMessage.isBroadcast})
      and ${extra}
    limit ${UNREAD_CAP}
  ) capped
)`;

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
