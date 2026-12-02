import type { Database } from "@avazal/db/client";
import { Data, Effect, Equal, Option, Redacted } from "effect";
import { readGithubDevelopmentPullByRepositoryId } from "../routes/github-development-provider";
import { decodeMergedPull } from "./github-merge-candidate";
import {
  type RecordedMergeIdentity,
  readScopedRecordedMerge,
} from "./github-recorded-merge-store";

interface ProjectAccess {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly projectScope: string;
}

interface RecordedMergeRequest {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly scope: {
    readonly installationId: string;
    readonly repositoryIds: readonly string[];
    readonly baseRefs: readonly string[];
    readonly projectScope: string;
  };
  readonly selector: Redacted.Redacted<RecordedMergeIdentity>;
}

const unavailable = { _tag: "Unavailable" } as const;
const MAX_TITLE_LENGTH = 256;
const MAX_BODY_LENGTH = 65_536;

type ScopedMerge = NonNullable<
  Effect.Effect.Success<ReturnType<typeof readScopedRecordedMerge>>
>;

const authoritySnapshot = (
  { grant, membership }: ScopedMerge,
  project: ProjectAccess,
  projectRevision: string
) =>
  Data.struct({
    ...project,
    projectRevision,
    membershipId: membership.id,
    membershipRole: membership.role,
    grantOwnerId: grant.ownerId,
    grantBoundAtMs: grant.boundAt.getTime(),
  });

const observedVersion = ({ fact }: ScopedMerge) =>
  Data.tuple(
    fact.pullRequestNumber,
    fact.mergedAt.getTime(),
    fact.receivedAt.getTime()
  );

export const makeGithubRecordedMergeResolver = <R>(
  db: typeof Database.Service,
  app: Parameters<typeof readGithubDevelopmentPullByRepositoryId>[0],
  origin: string,
  authorizeProject: (
    access: ProjectAccess
  ) => Effect.Effect<string | null, never, R>
) =>
  Effect.fn("GithubRecordedMerge.resolve")(function* ({
    actorUserId,
    organizationId,
    scope,
    selector,
  }: RecordedMergeRequest) {
    const identity = { ...Redacted.value(selector) };
    if (
      identity.organizationId !== organizationId ||
      identity.installationId !== scope.installationId ||
      !scope.repositoryIds.includes(identity.repositoryId) ||
      !scope.baseRefs.includes(identity.baseRef) ||
      scope.projectScope.trim().length === 0
    ) {
      return unavailable;
    }
    const project = {
      organizationId,
      actorUserId,
      projectScope: scope.projectScope,
    };
    const projectRevision = yield* authorizeProject(project);
    if (projectRevision === null) {
      return unavailable;
    }
    const read = readScopedRecordedMerge(db, actorUserId, identity);
    const record = yield* read;
    if (!record) {
      return unavailable;
    }
    const { fact } = record;
    const authority = authoritySnapshot(record, project, projectRevision);
    const observed = yield* readGithubDevelopmentPullByRepositoryId(
      app,
      origin,
      { id: record.grant.id, repositoryIds: [fact.repositoryId] },
      fact.repositoryId,
      fact.pullRequestNumber
    ).pipe(Effect.orElseSucceed(() => null));
    const pull = observed?.pull;
    const merged = decodeMergedPull(pull);
    if (
      !(observed && pull) ||
      Option.isNone(merged) ||
      (pull.title?.length ?? 0) > MAX_TITLE_LENGTH ||
      (pull.body?.length ?? 0) > MAX_BODY_LENGTH ||
      String(merged.value.id) !== fact.pullRequestId ||
      merged.value.number !== fact.pullRequestNumber ||
      String(merged.value.base.repo.id) !== fact.repositoryId ||
      merged.value.base.ref !== fact.baseRef ||
      merged.value.merge_commit_sha !== fact.mergeSha ||
      merged.value.merged_at.getTime() !== fact.mergedAt.getTime()
    ) {
      return unavailable;
    }
    const currentRevision = yield* authorizeProject(project);
    if (currentRevision !== projectRevision) {
      return unavailable;
    }
    const current = yield* read;
    if (
      !(
        current &&
        Equal.equals(observedVersion(current), observedVersion(record)) &&
        Equal.equals(
          authoritySnapshot(current, project, currentRevision),
          authority
        )
      )
    ) {
      return unavailable;
    }
    return {
      _tag: "Verified",
      evidence: Redacted.make({
        fact,
        authority,
        projection: observed.projection,
        text: { title: pull.title, body: pull.body ?? undefined },
      }),
    } as const;
  });
