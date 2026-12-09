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
import {
  customerRequests,
  requestRowId,
} from "@avazal/fixtures/customer-requests";
import {
  PULLS,
  type PullKey,
  pullUrl,
  REPOSITORY,
  REQUEST_LIST,
  REQUESTS,
  type RequestKey,
  type StoryRequest,
} from "@avazal/fixtures/story";
import { type ConversationId, toConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkMergeBaseline } from "@avazal/schema/tasks/work-completion";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { and, eq } from "drizzle-orm";
import type { Context } from "effect";
import { Effect } from "effect";
import { DemoUnavailable } from "../../demo-errors";
import { type DemoContext, minutesAgo } from "./context";
import {
  DEMO_BRANCHES,
  DEMO_MERGED_MINUTES_AGO,
  demoHeadSha,
  demoMergeSha,
  demoPullId,
  DEMO_INSTALLATION_ID as INSTALLATION_ID,
  DEMO_REPOSITORY_ID as REPOSITORY_ID,
} from "./github";

const LAUNCH_LIST_ID = "F0LAUNCHLIST";
const LAUNCH_CHANNEL = "C0DESIGN";
const DONE_FIELD = "ColDone";
const DAY = 60 * 24;

const LAUNCH_ROWS = [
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

interface WorkList {
  readonly channel: string;
  readonly links: Record<string, Link | undefined>;
  readonly listId: string;
  readonly rows: readonly string[];
}

const pull = (key: PullKey, context: DemoContext): WorkPull => {
  const { number, branch } = DEMO_BRANCHES[key];
  const merged = DEMO_MERGED_MINUTES_AGO[key];
  return {
    id: demoPullId(number),
    number,
    url: pullUrl(number),
    base: "main",
    head: branch,
    headRepositoryId: REPOSITORY_ID,
    headSha: demoHeadSha(number),
    state: merged === undefined ? "open" : "merged",
    mergedAt:
      merged === undefined ? null : minutesAgo(context, merged).toISOString(),
    mergeSha: merged === undefined ? null : demoMergeSha(number),
  };
};

const link = (
  kind: "branch" | "pull",
  selected: WorkPull,
  watching: boolean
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
    branchesDeleted: selected.state === "merged",
    pulls: [selected],
    selectedPullId: selected.id,
    version: 1,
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

const launchList = (context: DemoContext): WorkList => ({
  listId: LAUNCH_LIST_ID,
  channel: LAUNCH_CHANNEL,
  rows: LAUNCH_ROWS,
  links: {
    Rec0INVOICE: link("pull", pull("invoiceV3", context), true),
    Rec0CREDIT: link("branch", pull("creditBalance", context), false),
    Rec0PRORATION: link("pull", pull("proration", context), true),
  },
});

const requestLink = (key: PullKey, context: DemoContext): Link => {
  const selected = pull(key, context);
  return link("pull", selected, selected.state !== "merged");
};

const requestList = (context: DemoContext): WorkList => ({
  listId: REQUEST_LIST.fileId,
  channel: REQUEST_LIST.channel,
  rows: customerRequests.tasks.map((task) => task.id),
  links: Object.fromEntries(
    (Object.entries(REQUESTS) as [RequestKey, StoryRequest][]).flatMap(
      ([key, request]) =>
        request.pull === undefined
          ? []
          : [[requestRowId(key), requestLink(request.pull, context)]]
    )
  ),
});

const itemRow = (
  context: DemoContext,
  sourceWorkspaceId: string,
  listId: string,
  row: string,
  linked: Link | undefined
) => {
  const watching = linked?.watching ?? false;
  return {
    organizationId: context.owner.organizationId,
    sourceProvider: "slack",
    sourceWorkspaceId,
    sourceListId: listId,
    sourceRowId: row,
    mergeEnabled: watching,
    mergeRevision: watching ? 1 : 0,
    mergeActorId: watching ? context.owner.userId : null,
    mergeEnabledAt: watching ? minutesAgo(context, 3 * DAY) : null,
    mergeBaseline: watching && linked ? baselineOf(linked.pull, context) : null,
    completionVersion: row === "Rec0PRORATION" ? 1 : 0,
  };
};

const developmentRow = (
  context: DemoContext,
  workItemId: WorkItemId,
  conversationId: ConversationId,
  linked: Link
) => ({
  workItemId,
  organizationId: context.owner.organizationId,
  installationId: INSTALLATION_ID,
  repositoryId: REPOSITORY_ID,
  conversationId,
  revision: 1,
  linkedAt: minutesAgo(context, 4 * DAY),
  observedAt: context.now,
  projection: linked.development,
});

const completionRow = (
  context: DemoContext,
  workItemId: WorkItemId,
  conversationId: ConversationId
) => ({
  organizationId: context.owner.organizationId,
  workItemId,
  actorId: context.owner.userId,
  conversationId,
  fieldId: DONE_FIELD,
  version: 1,
  causeKey: `merge:${PULLS.proration.number}`,
  origin: "merge" as const,
  desired: true,
  ruleRevision: 1,
  linkRevision: 1,
  pullNumber: PULLS.proration.number,
  state: "verified" as const,
  changed: true,
});

type Transaction = Parameters<
  Parameters<Context.Tag.Service<typeof Database>["transaction"]>[0]
>[0];

const missingSandboxChat = () =>
  new DemoUnavailable({ reason: "demo seed needs the demo sandbox chat" });

const seedList = async (
  tx: Transaction,
  context: DemoContext,
  workspaceExternalId: string,
  list: WorkList
) => {
  const [conversation] = await tx
    .select({ id: chatConversation.id })
    .from(chatConversation)
    .where(
      and(
        eq(chatConversation.workspaceId, context.chatWorkspaceId),
        eq(chatConversation.externalId, list.channel)
      )
    );
  if (conversation === undefined) {
    throw missingSandboxChat();
  }
  const conversationId = toConversationId(conversation.id);
  const items = await tx
    .insert(workItem)
    .values(
      list.rows.map((row) =>
        itemRow(context, workspaceExternalId, list.listId, row, list.links[row])
      )
    )
    .returning({ id: workItem.id, row: workItem.sourceRowId });
  for (const item of items) {
    const linked = list.links[item.row];
    if (linked === undefined) {
      continue;
    }
    const workItemId = item.id as WorkItemId;
    await tx
      .insert(workDevelopment)
      .values(developmentRow(context, workItemId, conversationId, linked));
    if (item.row === "Rec0PRORATION") {
      await tx
        .insert(workCompletion)
        .values(completionRow(context, workItemId, conversationId));
    }
  }
};

export const seedWork = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { organizationId } = context.owner;
    const lists = [launchList(context), requestList(context)];
    yield* Effect.tryPromise(() =>
      db.transaction(async (tx) => {
        await tx
          .insert(githubInstallation)
          .values({
            id: INSTALLATION_ID,
            organizationId,
            repositoryIds: [REPOSITORY_ID],
          })
          .onConflictDoNothing();
        await tx
          .update(organization)
          .set({ automaticWorkCompletion: true })
          .where(eq(organization.id, organizationId));
        const [workspace] = await tx
          .select({ externalId: chatWorkspace.externalId })
          .from(chatWorkspace)
          .where(eq(chatWorkspace.id, context.chatWorkspaceId));
        if (workspace === undefined) {
          throw missingSandboxChat();
        }
        for (const list of lists) {
          await seedList(tx, context, workspace.externalId, list);
        }
      })
    ).pipe(
      Effect.mapError((failure) =>
        failure.error instanceof DemoUnavailable ? failure.error : failure
      )
    );
  }).pipe(Effect.withSpan("DemoSeed.work"));
