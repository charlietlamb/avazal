import { Database } from "@avazal/db/client";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Clock, Config, Data, Effect, Option } from "effect";
import { githubApiOrigin, githubAppConfig } from "../routes/github-app";
import {
  type DevelopmentIdentity,
  githubDevelopmentIdentity,
} from "../routes/github-development-identity";
import { resolveGithubDevelopment } from "../routes/github-development-provider";
import { delayUntilDue } from "./due-wakes";
import { githubInbox } from "./github-inbox";
import { makeGithubMergeFacts } from "./github-merge-facts";
import { reconcileGithubProjection } from "./github-projection";
import { githubReconciliationStore } from "./github-reconciliation-store";
import { makeWorkMergeObserver } from "./work-merge-observer";

const POLL_MS = 60 * 60_000;
const RETRY_FLOOR = "15 seconds";
const observeTime = Clock.currentTimeMillis.pipe(
  Effect.map((now) => new Date(now))
);
const repoEvents = new Set([
  "pull_request",
  "check_run",
  "check_suite",
  "pull_request_review",
  "push",
  "delete",
]);
const installationEvents = new Set([
  "installation",
  "installation_repositories",
]);
type ReconciliationStore = ReturnType<typeof githubReconciliationStore>;
type Target = Effect.Effect.Success<
  ReturnType<ReconciliationStore["scope"]>
>[number];
type Projection = NonNullable<Target["row"]["projection"]>;
type Resolve = (
  identity: DevelopmentIdentity
) => ReturnType<typeof resolveGithubDevelopment>;

const recordedDeletion = ({
  event,
  facts,
  receivedAt,
}: {
  readonly event: string;
  readonly facts: unknown;
  readonly receivedAt: Date;
}) =>
  event === "delete" &&
  typeof facts === "object" &&
  facts !== null &&
  "deletedBranch" in facts &&
  typeof facts.deletedBranch === "string"
    ? { branch: facts.deletedBranch, receivedAt }
    : undefined;

type Deletion = ReturnType<typeof recordedDeletion>;

class ProjectionConflict extends Data.TaggedError("ProjectionConflict") {}

const affectsLink = (deletion: Deletion, row: Target["row"]) =>
  deletion &&
  row.projection?.kind === "branch" &&
  deletion.branch === row.projection.branch &&
  row.linkedAt <= deletion.receivedAt
    ? deletion
    : undefined;

const refreshSelected = (previous: Projection, resolve: Resolve) =>
  Effect.gen(function* () {
    const url = previous.pulls.find(
      ({ id }) => id === previous.selectedPullId
    )?.url;
    const identity = url && githubDevelopmentIdentity(url);
    if (!identity) {
      return;
    }
    const verified = yield* resolve(identity).pipe(
      Effect.catchTag("Forbidden", () => Effect.succeed(null)),
      Effect.catchTag("ServiceUnavailable", () =>
        Effect.succeed("transient" as const)
      )
    );
    if (verified === "transient") {
      return verified;
    }
    return verified === null
      ? ("unavailable" as const)
      : { pull: verified.projection.pulls[0], descendant: verified.descendant };
  });

const selectedEvidence = (
  read:
    | { pull?: Projection["pulls"][number]; descendant?: boolean }
    | "unavailable"
    | undefined
) =>
  read === "unavailable"
    ? { pull: read, descendant: undefined }
    : { pull: read?.pull, descendant: read?.descendant };

const linkedHeadFor = (
  requested: Parameters<Resolve>[0],
  previous: Projection
) =>
  requested.kind === "branch" || previous.automaticallySelected
    ? previous.linkedHeadSha
    : undefined;

export const makeGithubReconciliation = Effect.gen(function* () {
  const database = yield* Database;
  const inbox = githubInbox(database);
  const store = githubReconciliationStore(database);
  const app = yield* githubAppConfig;
  const origin = yield* githubApiOrigin;
  const mergeFactsEnabled = yield* Config.boolean(
    "GITHUB_MERGE_FACTS_ENABLED"
  ).pipe(Config.withDefault(false));
  const recordMerge =
    mergeFactsEnabled && Option.isSome(app)
      ? yield* makeGithubMergeFacts(app.value, origin)
      : undefined;
  const publishObservation = yield* makeWorkMergeObserver;
  const knownDeletion = (row: Target["row"], deletion: Deletion) =>
    Effect.gen(function* () {
      const branch = row.projection?.kind === "branch" && row.projection.branch;
      if (!branch) {
        return;
      }
      const incoming = affectsLink(deletion, row);
      const pending = yield* store.pendingBranchDeletion(row, branch);
      return pending && (!incoming || pending < incoming.receivedAt)
        ? { branch, receivedAt: pending }
        : incoming;
    });
  const refresh = ({ row, grant }: Target, deletion?: Deletion) =>
    Effect.gen(function* () {
      const previous = row.projection;
      if (Option.isNone(app) || !previous) {
        return;
      }
      const startedAt = yield* observeTime;
      const publish = (projection: typeof previous) =>
        Effect.filterOrFail(
          publishObservation(row, projection, startedAt),
          (published) => published.length > 0,
          () => new ProjectionConflict()
        );
      const identity = githubDevelopmentIdentity(previous.url);
      if (!identity) {
        yield* publish({ ...previous, attention: "identity" });
        return;
      }
      const resolve = (requested: typeof identity) =>
        resolveGithubDevelopment(
          app.value,
          origin,
          [grant],
          requested,
          row.repositoryId,
          true,
          !previous.selectedPullId || previous.automaticallySelected === true,
          linkedHeadFor(requested, previous)
        );
      const current = yield* resolve(identity).pipe(
        Effect.tapErrorTag("ServiceUnavailable", () =>
          store.deferPoll(row, startedAt)
        ),
        Effect.catchTag("Forbidden", () => Effect.succeed(null))
      );
      const selectedRead =
        identity.kind === "branch"
          ? yield* refreshSelected(previous, resolve)
          : { pull: current?.projection.pulls[0], descendant: undefined };
      const deleted = yield* knownDeletion(row, deletion);
      if (selectedRead === "transient") {
        yield* store.deferPoll(row, startedAt);
        if (deleted) {
          return yield* new ProjectionConflict();
        }
        return;
      }
      const evidence = selectedEvidence(selectedRead);
      const projection = reconcileGithubProjection(
        previous,
        current?.projection ?? "unavailable",
        evidence.pull,
        deleted?.receivedAt,
        {
          linkedAt: row.linkedAt,
          branchCreatedAt: current?.branchCreatedAt,
          branchCreationId: current?.branchCreationId,
          descendant: current?.descendant,
          selectedDescendant: evidence.descendant,
        }
      );
      yield* publish(projection);
    }).pipe(Effect.withSpan("GithubReconciliation.refresh"));

  const refreshDeliveryTarget = (target: Target, deletion: Deletion) =>
    refresh(target, deletion).pipe(
      Effect.catchTag("ProjectionConflict", () =>
        Effect.gen(function* () {
          const { organizationId, workItemId } = target.row;
          const latest = yield* store.forWork(organizationId, workItemId);
          if (latest) {
            yield* refresh(latest, deletion);
          }
        })
      )
    );

  const refreshScope = (
    installationId: string,
    repositoryId: string | null,
    deletion: Deletion
  ) =>
    Effect.gen(function* () {
      let after: WorkItemId | null = null;
      for (;;) {
        const targets: Target[] = yield* store.scope(
          installationId,
          repositoryId,
          after
        );
        const last = targets.at(-1);
        if (!last) {
          break;
        }
        yield* Effect.forEach(
          targets,
          (target) => refreshDeliveryTarget(target, deletion),
          { concurrency: 4, discard: true }
        );
        after = last.row.workItemId;
      }
    });

  const process = (id: string) =>
    Effect.gen(function* () {
      if (Option.isNone(app)) {
        return;
      }
      const claimedAt = yield* observeTime;
      const delivery = yield* inbox.claim(id, claimedAt);
      if (!delivery) {
        return;
      }
      yield* Effect.annotateCurrentSpan({
        queueAgeMs: Math.max(
          0,
          claimedAt.getTime() - delivery.receivedAt.getTime()
        ),
        attempt: delivery.fence,
        mergeFactsEnabled,
      });
      const merged = recordMerge
        ? yield* Effect.either(recordMerge(delivery))
        : undefined;
      const { installationId, repositoryId, event } = delivery;
      if (
        installationId &&
        (installationEvents.has(event) ||
          (repositoryId && repoEvents.has(event)))
      ) {
        yield* refreshScope(
          installationId,
          repositoryId,
          recordedDeletion(delivery)
        ).pipe(Effect.withSpan("GithubReconciliation.refreshScope"));
      }
      if (merged) {
        yield* merged;
      }
      yield* inbox.settle(id, delivery.fence, yield* observeTime);
    }).pipe(
      Effect.withSpan("GithubReconciliation.process"),
      Effect.annotateLogs({ deliveryId: id })
    );

  const recover = () =>
    Effect.gen(function* () {
      if (Option.isNone(app)) {
        return Option.none();
      }
      const now = yield* observeTime;
      const pending = yield* inbox.due(now);
      yield* Effect.forEach(
        pending,
        ({ id }) => process(id).pipe(Effect.ignoreLogged),
        { concurrency: 2, discard: true }
      );
      const targets = yield* store.stale(new Date(now.getTime() - POLL_MS));
      yield* Effect.forEach(
        targets,
        (target) => refresh(target).pipe(Effect.ignoreLogged),
        { concurrency: 4, discard: true }
      );
      const [nextDelivery, oldestPoll] = yield* Effect.all([
        inbox.nextDue(),
        store.oldestPoll(),
      ]);
      return delayUntilDue(yield* observeTime, RETRY_FLOOR, [
        nextDelivery,
        oldestPoll && new Date(oldestPoll.getTime() + POLL_MS),
      ]);
    }).pipe(Effect.withSpan("GithubReconciliation.recover"));

  const refreshWork = (organizationId: string, workItemId: WorkItemId) =>
    Effect.gen(function* () {
      const target = yield* store.forWork(organizationId, workItemId);
      if (target) {
        yield* refresh(target);
      }
    }).pipe(Effect.withSpan("GithubReconciliation.refreshWork"));

  return { process, recover, refreshWork };
});
