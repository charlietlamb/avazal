import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { ChatAccountId } from "@avazal/schema/chat/ids";
import { and, eq, ne } from "drizzle-orm";
import { Effect, Schema } from "effect";

interface ChatMember {
  readonly organizationId: string;
  readonly userId: string;
}

const toAccountIds = Schema.decodeUnknownSync(Schema.Array(ChatAccountId));

export const connectedChatAccounts = (member: ChatMember) =>
  Effect.flatMap(Database, (db) =>
    tracedQuery("MemberChatAccounts")("connected")(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(
          and(
            eq(chatAccount.organizationId, member.organizationId),
            eq(chatAccount.userId, member.userId),
            ne(chatAccount.status, "revoked")
          )
        )
    )
  ).pipe(Effect.map((rows) => toAccountIds(rows.map((row) => row.id))));
