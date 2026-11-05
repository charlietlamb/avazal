import type { SealedTables } from "@avazal/crypto/sealed-tables";
import { chatSidebarImport } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat-ids";
import type { SlackSidebarPrefs } from "@avazal/schema/chat-slack-sidebar";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatSidebarImports } from "./sealed-tables";
import type { Db, Tx } from "./tx";

export interface SlackSidebarView {
  readonly latestAt: (externalId: string) => Date | null;
  readonly prefs: SlackSidebarPrefs | null;
}

export const slackSidebarOf = (
  db: Db | Tx,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId
): Effect.Effect<SlackSidebarView> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select()
        .from(chatSidebarImport)
        .where(eq(chatSidebarImport.accountId, accountId))
    );
    const [row] = yield* sealed.open(ChatSidebarImports, rows);
    const latest = new Map(
      (row?.snapshot.activity ?? []).map((entry) => [
        entry.conversationId as string,
        entry.latestAt,
      ])
    );
    return {
      prefs: row?.snapshot.prefs ?? null,
      latestAt: (externalId) => latest.get(externalId) ?? null,
    };
  });

export const laterOf = (left: Date | null, right: Date | null) => {
  if (left === null) {
    return right;
  }
  return right !== null && right > left ? right : left;
};
