import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatWorkspace,
  githubInstallation,
  organization,
  workCompletion,
  workDevelopment,
  workItem,
} from "@avazal/db/schema";
import { pullUrl, REPOSITORY } from "@avazal/fixtures/story";
import { toConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkMergeBaseline } from "@avazal/schema/tasks/work-completion";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { type DemoContext, minutesAgo } from "./context";
import {
  DEMO_BRANCHES,
  DEMO_PRORATION_MERGED_MINUTES_AGO,
  demoHeadSha,
  demoMergeSha,
  demoPullId,
  DEMO_INSTALLATION_ID as INSTALLATION_ID,
  DEMO_REPOSITORY_ID as REPOSITORY_ID,
} from "./github";

const { creditBalance, invoiceV3, proration } = DEMO_BRANCHES;
const LIST_ID = "F0LAUNCHLIST";
const DONE_FIELD = "ColDone";
const DAY = 60 * 24;

const ROWS = [
  "Rec0CREDIT",
  "Rec0RATECARD",
  "Rec0INVOICE",
  "Rec0FAQ",
  "Rec0PRORATION",
  "Rec0FIRSTRUN",
];

interface Link {
  readonly development: WorkDevelopment;
  readonly pull: WorkPull;
  readonly watching: boolean;
}

const pull = (
  { number, branch }: { readonly number: number; readonly branch: string },
  extra: Partial<WorkPull> = {}
): WorkPull => ({
  id: demoPullId(number),
  number,
  url: pullUrl(number),
  base: "main",
  head: branch,
  headRepositoryId: REPOSITORY_ID,
  headSha: demoHeadSha(number),
  state: "open",
  mergedAt: null,
  mergeSha: null,
  ...extra,
});

const link = (
  kind: "branch" | "pull",
  selected: WorkPull,
  watching: boolean,
  extra: Partial<WorkDevelopment> = {}
): Link => ({
  pull: selected,
  watching,
  development: {
    kind,
    url:
      kind === "pull"
        ? selected.url
        : `${REPOSITORY.url}/tree/${selected.head}`,
    repository: REPOSITORY.full,
    branch: selected.head,
    branchesDeleted: false,
    pulls: [selected],
    selectedPullId: selected.id,
    version: 1,
    ...extra,
  },
});

const baselineOf = (
  selected: WorkPull,
  context: DemoContext
): WorkMergeBaseline => ({
  ruleRevision: 1,
  linkRevision: 1,
  repositoryId: REPOSITORY_ID,
  pullId: selected.id,
  base: selected.base,
  head: selected.head,
  headRepositoryId: REPOSITORY_ID,
  fieldId: DONE_FIELD,
  boundAt: minutesAgo(context, 3 * DAY).toISOString(),
});

const linksOf = (context: DemoContext): Record<string, Link | undefined> => ({
  Rec0INVOICE: link("pull", pull(invoiceV3), true),
  Rec0CREDIT: link("branch", pull(creditBalance), false),
  Rec0PRORATION: link(
    "pull",
    pull(proration, {
      state: "merged",
      mergedAt: minutesAgo(
        context,
        DEMO_PRORATION_MERGED_MINUTES_AGO
      ).toISOString(),
      mergeSha: demoMergeSha(proration.number),
    }),
    true,
    { branchesDeleted: true }
  ),
});

const itemRow = (
  context: DemoContext,
  sourceWorkspaceId: string,
  row: string,
  linked: Link | undefined
) => {
  const watching = linked?.watching ?? false;
  return {
    organizationId: context.owner.organizationId,
    sourceProvider: "slack",
    sourceWorkspaceId,
    sourceListId: LIST_ID,
    sourceRowId: row,
    mergeEnabled: watching,
    mergeRevision: watching ? 1 : 0,
    mergeActorId: watching ? context.owner.userId : null,
    mergeEnabledAt: watching ? minutesAgo(context, 3 * DAY) : null,
    mergeBaseline: watching && linked ? baselineOf(linked.pull, context) : null,
    completionVersion: row === "Rec0PRORATION" ? 1 : 0,
  };
};

export const seedWork = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { organizationId, userId } = context.owner;
    const links = linksOf(context);
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx
          .insert(githubInstallation)
          .values({
            id: INSTALLATION_ID,
            organizationId,
            githubOwnerId: "1",
            repositoryIds: [REPOSITORY_ID],
            boundAt: minutesAgo(context, 14 * DAY),
          })
          .onConflictDoNothing();
        await tx
          .update(organization)
          .set({ automaticWorkCompletion: true })
          .where(eq(organization.id, organizationId));
        const [design] = await tx
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, context.chatWorkspaceId),
              eq(chatConversation.externalId, "C0DESIGN")
            )
          );
        const [workspace] = await tx
          .select({ externalId: chatWorkspace.externalId })
          .from(chatWorkspace)
          .where(eq(chatWorkspace.id, context.chatWorkspaceId));
        if (design === undefined || workspace === undefined) {
          throw new Error("demo seed needs the canonical sandbox chat");
        }
        const conversationId = toConversationId(design.id);
        const items = await tx
          .insert(workItem)
          .values(
            ROWS.map((row) =>
              itemRow(context, workspace.externalId, row, links[row])
            )
          )
          .returning({ id: workItem.id, row: workItem.sourceRowId });
        for (const item of items) {
          const linked = links[item.row];
          if (linked === undefined) {
            continue;
          }
          const workItemId = item.id as WorkItemId;
          await tx.insert(workDevelopment).values({
            workItemId,
            organizationId,
            installationId: INSTALLATION_ID,
            repositoryId: REPOSITORY_ID,
            conversationId,
            linkedByUserId: userId,
            revision: 1,
            linkedAt: minutesAgo(context, 4 * DAY),
            observedAt: context.now,
            projection: linked.development,
          });
          if (item.row === "Rec0PRORATION") {
            await tx.insert(workCompletion).values({
              organizationId,
              workItemId,
              actorId: userId,
              conversationId,
              fieldId: DONE_FIELD,
              version: 1,
              causeKey: `merge:${proration.number}`,
              origin: "merge",
              desired: true,
              ruleRevision: 1,
              linkRevision: 1,
              pullNumber: proration.number,
              state: "verified",
              changed: true,
            });
          }
        }
      })
    );
  }).pipe(Effect.withSpan("DemoSeed.work"));
