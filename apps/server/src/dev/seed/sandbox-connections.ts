import { Database } from "@avazal/db/client";
import { chatWorkspace, mailAccount } from "@avazal/db/schema";
import { SANDBOX_PROVIDER_ID } from "@avazal/mail/services/providers/sandbox-provider";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { and, eq, ne, type SQL } from "drizzle-orm";
import { Data, Effect } from "effect";

export const SANDBOX_CHAT_PROVIDER: typeof ChatProviderId.Type = "sandbox";

export class RealConnectionsInTestOrg extends Data.TaggedError(
  "RealConnectionsInTestOrg"
)<{
  readonly organizationId: string;
  readonly providers: readonly string[];
}> {
  override get message(): string {
    return `The test org has real connected accounts (${this.providers.join(", ")}). Refusing to reseed it so their data is not wiped. Disconnect them or connect them to a different org.`;
  }
}

export const sandboxMailboxes = (organizationId: string): SQL | undefined =>
  and(
    eq(mailAccount.organizationId, organizationId),
    eq(mailAccount.provider, SANDBOX_PROVIDER_ID)
  );

export const sandboxChatWorkspaces = (
  organizationId: string
): SQL | undefined =>
  and(
    eq(chatWorkspace.organizationId, organizationId),
    eq(chatWorkspace.provider, SANDBOX_CHAT_PROVIDER)
  );

export const realMailboxes = (organizationId: string): SQL | undefined =>
  and(
    eq(mailAccount.organizationId, organizationId),
    ne(mailAccount.provider, SANDBOX_PROVIDER_ID)
  );

export const realChatWorkspaces = (organizationId: string): SQL | undefined =>
  and(
    eq(chatWorkspace.organizationId, organizationId),
    ne(chatWorkspace.provider, SANDBOX_CHAT_PROVIDER)
  );

export const refuseRealConnections = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [mail, chat] = yield* Effect.all(
      [
        Effect.promise(() =>
          db
            .selectDistinct({ provider: mailAccount.provider })
            .from(mailAccount)
            .where(realMailboxes(organizationId))
        ),
        Effect.promise(() =>
          db
            .selectDistinct({ provider: chatWorkspace.provider })
            .from(chatWorkspace)
            .where(realChatWorkspaces(organizationId))
        ),
      ],
      { concurrency: 2 }
    );
    const providers = [...mail, ...chat].map((row) => row.provider);
    if (providers.length > 0) {
      return yield* new RealConnectionsInTestOrg({ organizationId, providers });
    }
  }).pipe(Effect.withSpan("DevSeed.refuseRealConnections"));
