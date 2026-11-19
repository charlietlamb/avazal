import { Database } from "@avazal/db/client";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Clock, Effect, Option, Schema } from "effect";
import { githubApiOrigin, githubAppConfig } from "../routes/github-app";
import {
  type DevelopmentIdentity,
  githubDevelopmentIdentity,
} from "../routes/github-development-identity";
import { resolveGithubDevelopment } from "../routes/github-development-provider";
import { githubInbox } from "./github-inbox";
import { reconcileGithubProjection } from "./github-projection";
import { githubReconciliationStore } from "./github-reconciliation-store";

const POLL_MS = 5 * 60_000;
const observeTime = Clock.currentTimeMillis.pipe(
  Effect.map((now) => new Date(now))
);
const decodeDeletion = Schema.decodeUnknownOption(
  Schema.Struct({
    deletedBranch: Schema.String,
  })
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
      Effect.catchTag("Forbidden", () => Effect.succeed(null))
    );
    return verified?.projection.pulls[0];
  });

export const makeGithubReconciliation = Effect.gen(function* () {
  const database = yield* Database;
  const inbox = githubInbox(database);
  const store = githubReconciliationStore(database);
  const app = yield* githubAppConfig;
  const origin = yield* githubApiOrigin;

  const refresh = ({ row, grant }: Target, deletedBranch?: string) =>
    Effect.gen(function* () {
      const previous = row.projection;
      if (Option.isNone(app) || !previous) {
        return;
      }
      const startedAt = yield* observeTime;
      const publish = (projection: typeof previous) =>
        store.publish(row, projection, startedAt);
      if (previous.kind === "branch" && deletedBranch === previous.branch) {
        yield* store.markDeleted(row, deletedBranch);
        return;
      }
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
          row.repositoryId
        );
      const current = yield* resolve(identity).pipe(
        Effect.catchTag("Forbidden", () =>
          Effect.as(
            publish({
              ...previous,
              branchesDeleted:
                previous.kind === "branch" || previous.branchesDeleted,
              attention: "grant",
            }),
            null
          )
        )
      );
      if (!current) {
        return;
      }
      const selected =
        identity.kind === "branch"
          ? yield* refreshSelected(previous, resolve)
          : current.projection.pulls[0];
      yield* publish(
        reconcileGithubProjection(previous, current.projection, selected)
      );
    }).pipe(Effect.withSpan("GithubReconciliation.refresh"));

  const refreshScope = (
    installationId: string,
    repositoryId: string | null,
    branch: string | undefined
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
        yield* Effect.forEach(targets, (target) => refresh(target, branch), {
          concurrency: 4,
          discard: true,
        });
        after = last.row.workItemId;
      }
    });

  const process = (id: string) =>
    Effect.gen(function* () {
      if (Option.isNone(app)) {
        return;
      }
      const delivery = yield* inbox.claim(id, yield* observeTime);
      if (!delivery) {
        return;
      }
      const { installationId, repositoryId, event } = delivery;
      if (
        installationId &&
        (installationEvents.has(event) ||
          (repositoryId && repoEvents.has(event)))
      ) {
        const deletion = decodeDeletion(delivery.facts);
        const branch = Option.isSome(deletion)
          ? deletion.value.deletedBranch
          : undefined;
        yield* refreshScope(installationId, repositoryId, branch);
      }
      yield* inbox.settle(id, delivery.fence, yield* observeTime);
    }).pipe(
      Effect.withSpan("GithubReconciliation.process"),
      Effect.annotateLogs({ deliveryId: id })
    );

  const recover = () =>
    Effect.gen(function* () {
      if (Option.isNone(app)) {
        return;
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
    }).pipe(Effect.withSpan("GithubReconciliation.recover"));

  return { process, recover };
});
