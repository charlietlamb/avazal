import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatSidebarImport } from "@avazal/db/schema";
import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type {
  SlackNotificationSettings,
  SlackSidebarPrefs,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import type { Db, Tx } from "../db/tx";
import { ChatSidebarImports } from "../sealing/sealed-tables";

type SectionSettings = Pick<SidebarSection, "filter" | "sort">;

export const followAllThreadsOf = (notifications?: SlackNotificationSettings) =>
  new Set(
    (notifications?.channels ?? [])
      .filter((channel) => channel.followAllThreads)
      .map((channel) => channel.conversationId)
  );

export interface SlackSidebarView {
  readonly followAll: readonly ExternalId[];
  readonly latestAt: (externalId: string) => Date | null;
  readonly notifications: boolean;
  readonly prefs: SlackSidebarPrefs | null;
  readonly settingsOf: (externalId: string | null) => SectionSettings;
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
    const settings = new Map(
      (row?.snapshot.sections ?? []).map(
        (section): [string, SectionSettings] => [
          section.externalId,
          {
            ...(section.sort === undefined ? {} : { sort: section.sort }),
            ...(section.filter === undefined ? {} : { filter: section.filter }),
          },
        ]
      )
    );
    return {
      notifications: row?.snapshot.notifications != null,
      followAll: [...followAllThreadsOf(row?.snapshot.notifications)],
      prefs: row?.snapshot.prefs ?? null,
      latestAt: (externalId) => latest.get(externalId) ?? null,
      settingsOf: (externalId) =>
        (externalId === null ? undefined : settings.get(externalId)) ?? {},
    };
  });

export const laterOf = (left: Date | null, right: Date | null) => {
  if (left === null) {
    return right;
  }
  return right !== null && right > left ? right : left;
};
