import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { HttpApiError } from "@effect/platform";
import { Effect, Redacted, Schema } from "effect";
import { githubInstallationToken, githubRequest } from "./github-app";
import {
  branchPath,
  type DevelopmentIdentity,
  GithubPull,
  GithubRepository,
  githubBranchUrl,
  githubPullUrl,
} from "./github-development-identity";

type App = Parameters<typeof githubInstallationToken>[0];
interface Grant {
  readonly id: string;
  readonly repositoryIds: readonly string[];
}

interface RepositoryRead {
  readonly canonical: string;
  readonly get: <A, I>(
    path: string,
    schema: Schema.Schema<A, I>
  ) => Effect.Effect<
    A,
    HttpApiError.Forbidden | HttpApiError.ServiceUnavailable
  >;
  readonly path: string;
  readonly repo: typeof GithubRepository.Type;
}

const GithubRef = Schema.Struct({
  ref: Schema.String,
  object: Schema.Struct({ sha: Schema.NonEmptyString }),
});
const GithubRefs = Schema.Array(GithubRef);
const BranchCreations = Schema.Array(
  Schema.Struct({
    id: Schema.optional(Schema.Number),
    ref: Schema.String,
    timestamp: Schema.DateFromString,
  })
);
const Compare = Schema.Struct({
  status: Schema.Literal("ahead", "identical", "behind", "diverged"),
});

const descendsFrom = (read: RepositoryRead, base?: string, head?: string) => {
  if (!(base && head)) {
    return Effect.succeed(undefined);
  }
  if (base === head) {
    return Effect.succeed(true);
  }
  return read
    .get(
      `${read.path}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
      Compare
    )
    .pipe(
      Effect.map(({ status }) => status === "ahead" || status === "identical"),
      Effect.catchTag("Forbidden", () => Effect.succeed(undefined))
    );
};
const pullPage = Schema.Array(GithubPull);
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

const workPull = (pull: GithubPull, repository: string): WorkPull => ({
  id: String(pull.id),
  number: pull.number,
  url: githubPullUrl(repository, pull.number),
  base: pull.base.ref,
  head: pull.head.ref,
  headRepositoryId: pull.head.repo ? String(pull.head.repo.id) : null,
  headSha: pull.head.sha,
  createdAt: pull.created_at,
  state: pull.merged && pull.merged_at ? "merged" : pull.state,
  mergedAt: pull.merged_at,
  mergeSha: pull.merge_commit_sha,
});

const fetchPull = ({ path, repo, get }: RepositoryRead, number: number) =>
  Effect.gen(function* () {
    const pull = yield* get(`${path}/pulls/${number}`, GithubPull);
    if (
      pull.number !== number ||
      pull.base.repo.id !== repo.id ||
      pull.merged === undefined
    ) {
      return yield* new HttpApiError.Forbidden();
    }
    return pull;
  });

const githubPullDevelopment = (pull: GithubPull, canonical: string) => {
  const verified = workPull(pull, canonical);
  return {
    kind: "pull" as const,
    repository: canonical,
    url: verified.url,
    branch: pull.head.ref,
    branchesDeleted: false,
    pulls: [verified],
    selectedPullId: verified.state === "open" ? verified.id : null,
  };
};

const observePull = (read: RepositoryRead, number: number) =>
  fetchPull(read, number).pipe(
    Effect.map((pull) => githubPullDevelopment(pull, read.canonical))
  );

const exactOpenHeads = (
  { canonical, path, repo, get }: RepositoryRead,
  branch: string
) =>
  Effect.gen(function* () {
    const pulls = new Map<string, WorkPull>();
    const head = encodeURIComponent(`${repo.owner.login}:${branch}`);
    for (let page = 1; page <= MAX_PAGES; page++) {
      const candidates = yield* get(
        `${path}/pulls?state=open&head=${head}&per_page=${PAGE_SIZE}&page=${page}`,
        pullPage
      );
      for (const pull of candidates) {
        if (
          pull.state === "open" &&
          pull.base.repo.id === repo.id &&
          pull.head.repo?.id === repo.id &&
          pull.head.ref === branch
        ) {
          const verified = workPull(pull, canonical);
          pulls.set(verified.id, verified);
        }
      }
      if (candidates.length < PAGE_SIZE) {
        return [...pulls.values()];
      }
    }
    return yield* new HttpApiError.ServiceUnavailable();
  });

const observeBranch = (
  read: RepositoryRead,
  branch: string,
  allowAbsent: boolean,
  verifyGeneration: boolean,
  linkedHead?: string
) =>
  Effect.gen(function* () {
    const suffix = branchPath(branch);
    const ref = `refs/heads/${branch}`;
    const providerRef = allowAbsent
      ? (yield* read.get(
          `${read.path}/git/matching-refs/heads/${suffix}`,
          GithubRefs
        )).find((match) => match.ref === ref)
      : yield* read.get(`${read.path}/git/ref/heads/${suffix}`, GithubRef);
    if (providerRef && providerRef.ref !== ref) {
      return yield* new HttpApiError.Forbidden();
    }
    const branchHeadSha = providerRef?.object.sha;
    const pulls = branchHeadSha
      ? (yield* exactOpenHeads(read, branch)).filter(
          (pull) => pull.headSha === branchHeadSha
        )
      : [];
    const creations = verifyGeneration
      ? yield* read.get(
          `${read.path}/activity?activity_type=branch_creation&ref=${encodeURIComponent(ref)}&per_page=1`,
          BranchCreations
        )
      : [];
    const creation = creations.find((entry) => entry.ref === ref);
    return {
      branchCreatedAt: creation?.timestamp,
      branchCreationId: creation?.id,
      descendant:
        pulls.length > 0
          ? yield* descendsFrom(read, linkedHead, branchHeadSha)
          : undefined,
      projection: {
        kind: "branch" as const,
        repository: read.canonical,
        url: githubBranchUrl(read.canonical, branch),
        branch,
        branchesDeleted: providerRef === undefined,
        linkedHeadSha: branchHeadSha,
        linkedCreationId: creation?.id,
        automaticallySelected: pulls.length === 1 ? true : undefined,
        pulls,
        selectedPullId: pulls.length === 1 ? (pulls[0]?.id ?? null) : null,
      },
    };
  });

const openRepository = (
  app: App,
  origin: string,
  grant: Grant,
  location:
    | Pick<DevelopmentIdentity, "owner" | "repo">
    | { repositoryId: string }
) =>
  Effect.gen(function* () {
    const expectedRepositoryId =
      "repositoryId" in location ? location.repositoryId : undefined;
    if (
      expectedRepositoryId !== undefined &&
      !grant.repositoryIds.includes(expectedRepositoryId)
    ) {
      return yield* new HttpApiError.Forbidden();
    }
    const token = yield* githubInstallationToken(app, grant.id, origin);
    const get: RepositoryRead["get"] = (path, schema) =>
      githubRequest(path, Redacted.value(token), schema, origin);
    const repo = yield* get(
      "repositoryId" in location
        ? `/repositories/${encodeURIComponent(location.repositoryId)}`
        : `/repos/${location.owner}/${location.repo}`,
      GithubRepository
    );
    const repositoryId = String(repo.id);
    if (
      !grant.repositoryIds.includes(repositoryId) ||
      (expectedRepositoryId !== undefined &&
        repositoryId !== expectedRepositoryId)
    ) {
      return yield* new HttpApiError.Forbidden();
    }
    const canonical = `${repo.owner.login}/${repo.name}`;
    const repository: RepositoryRead = {
      canonical,
      path: `/repos/${canonical}`,
      repo,
      get,
    };
    return { repositoryId, repository };
  });

const observe = (
  app: App,
  origin: string,
  grant: Grant,
  identity: DevelopmentIdentity,
  expectedRepositoryId?: string,
  allowAbsentBranch = false,
  verifyGeneration = false,
  linkedHead?: string
) =>
  Effect.gen(function* () {
    const { repositoryId, repository } = yield* openRepository(
      app,
      origin,
      grant,
      expectedRepositoryId === undefined
        ? identity
        : { repositoryId: expectedRepositoryId }
    );
    const observation: {
      readonly branchCreatedAt?: Date;
      readonly branchCreationId?: number;
      readonly descendant?: boolean;
      readonly projection: Omit<WorkDevelopment, "version">;
    } = yield* identity.kind === "pull"
      ? Effect.gen(function* () {
          const projection = yield* observePull(repository, identity.number);
          const descendant = yield* descendsFrom(
            repository,
            linkedHead,
            projection.pulls[0]?.headSha
          );
          return { projection, descendant };
        })
      : observeBranch(
          repository,
          identity.branch,
          allowAbsentBranch,
          verifyGeneration,
          linkedHead
        );
    return { repositoryId, ...observation };
  });

const firstGrantThatReads = <A extends object>(
  grants: readonly Grant[],
  attempt: (
    grant: Grant
  ) => Effect.Effect<
    A,
    HttpApiError.Forbidden | HttpApiError.ServiceUnavailable
  >
) =>
  Effect.gen(function* () {
    let unavailable = false;
    for (const grant of grants) {
      const result = yield* Effect.either(attempt(grant));
      if (result._tag === "Right") {
        return { ...result.right, installationId: grant.id };
      }
      unavailable ||= result.left._tag === "ServiceUnavailable";
    }
    if (unavailable) {
      return yield* new HttpApiError.ServiceUnavailable();
    }
    return yield* new HttpApiError.Forbidden();
  });

export const resolveGithubDevelopment = (
  app: App,
  origin: string,
  grants: readonly Grant[],
  identity: DevelopmentIdentity,
  expectedRepositoryId?: string,
  allowAbsentBranch = false,
  verifyGeneration = false,
  linkedHead?: string
) =>
  firstGrantThatReads(grants, (grant) =>
    observe(
      app,
      origin,
      grant,
      identity,
      expectedRepositoryId,
      allowAbsentBranch,
      verifyGeneration,
      linkedHead
    )
  ).pipe(Effect.withSpan("GitHubDevelopment.resolve"));

export const readGithubPullText = (
  app: App,
  origin: string,
  grants: readonly Grant[],
  identity: Extract<DevelopmentIdentity, { readonly kind: "pull" }>
) =>
  firstGrantThatReads(grants, (grant) =>
    Effect.gen(function* () {
      const { repository } = yield* openRepository(
        app,
        origin,
        grant,
        identity
      );
      const { title, body } = yield* fetchPull(repository, identity.number);
      return { title, body: body ?? undefined };
    })
  ).pipe(Effect.withSpan("GitHubDevelopment.readPullText"));

export const readGithubDevelopmentPullByRepositoryId = (
  app: App,
  origin: string,
  grant: Grant,
  repositoryId: string,
  number: number
) =>
  Effect.gen(function* () {
    const { repository } = yield* openRepository(app, origin, grant, {
      repositoryId,
    });
    const pull = yield* fetchPull(repository, number);
    return {
      pull,
      projection: githubPullDevelopment(pull, repository.canonical),
    };
  }).pipe(Effect.withSpan("GitHubDevelopment.readPullByRepositoryId"));

export const readGithubPullByRepositoryId = (
  ...args: Parameters<typeof readGithubDevelopmentPullByRepositoryId>
) =>
  readGithubDevelopmentPullByRepositoryId(...args).pipe(
    Effect.map(({ pull }) => pull)
  );
