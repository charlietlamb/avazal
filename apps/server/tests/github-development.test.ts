import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Jev, suggestDevelopmentCandidate } from "@avazal/ai/services/jev/jev";
import { makeJevMemory } from "@avazal/ai/services/jev/jev-memory";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { Effect, Redacted } from "effect";
import { githubDevelopmentIdentity } from "../src/routes/github-development-identity";
import { resolveGithubDevelopment } from "../src/routes/github-development-provider";
import { reconcileGithubProjection } from "../src/worker/github-projection";
import { eligibleMerge } from "../src/worker/work-merge-observer";

test("a PR observed open can merge in the same GitHub timestamp second", () => {
  const baseline = {
    ruleRevision: 1,
    linkRevision: 2,
    repositoryId: "22",
    pullId: "71",
    base: "main",
    head: "dev",
    headRepositoryId: "22",
    fieldId: "done",
    boundAt: "2026-01-01T00:00:01.999Z",
  };
  const merged = {
    id: "71",
    number: 7,
    url: "https://github.com/acme/app/pull/7",
    base: "main",
    head: "dev",
    headRepositoryId: "22",
    headSha: "head",
    state: "merged" as const,
    mergedAt: "2026-01-01T00:00:01Z",
    mergeSha: "merged",
  };
  expect(eligibleMerge(baseline, merged, "22", "done")).toBe(true);
  expect(
    eligibleMerge(
      baseline,
      { ...merged, mergedAt: "2026-01-01T00:00:00Z" },
      "22",
      "done"
    )
  ).toBe(false);
});

test("reconciliation retains the exact selected PR and pauses a changed target or deleted branch", () => {
  const observedMissingAt = new Date("2026-01-01T00:00:01.500Z");
  const selected = {
    id: "71",
    number: 7,
    url: "https://github.com/acme/app/pull/7",
    base: "main",
    head: "dev",
    headRepositoryId: "22",
    headSha: "head",
    state: "open" as const,
    mergedAt: null,
    mergeSha: null,
  };
  const old = {
    kind: "branch" as const,
    repository: "acme/app",
    branch: "dev",
    branchHeadSha: selected.headSha,
    url: "https://github.com/acme/app/tree/dev",
    branchesDeleted: false,
    version: 2,
    pulls: [selected],
    selectedPullId: selected.id,
  };
  const later = { ...selected, id: "72", number: 8 };
  const next = { ...old, pulls: [later], selectedPullId: later.id };
  const merged = {
    ...selected,
    state: "merged" as const,
    mergedAt: "2026-01-01T00:00:00Z",
    mergeSha: "merged",
  };
  expect(reconcileGithubProjection(old, next, merged)).toEqual({
    ...next,
    pulls: [merged, later],
    selectedPullId: selected.id,
  });
  expect(
    reconcileGithubProjection(old, next, { ...selected, base: "release" })
  ).toEqual({
    ...old,
    attention: "target",
  });
  const deleted = {
    ...old,
    branchesDeleted: true,
    branchAbsenceVerified: true,
  };
  const recreated = {
    ...deleted,
    branchesDeleted: false,
    attention: "identity" as const,
    branchMergeStatus: "invalidated" as const,
  };
  const observedMissing = {
    ...deleted,
    branchMissingAt: observedMissingAt.toISOString(),
  };
  expect(reconcileGithubProjection(old, observedMissing, merged)).toMatchObject(
    {
      branchesDeleted: true,
      branchAbsenceVerified: true,
      selectedPullId: selected.id,
      pulls: [merged],
    }
  );
  expect(
    reconcileGithubProjection(old, observedMissing, {
      ...merged,
      base: "release",
    })
  ).toMatchObject({ branchesDeleted: true, pulls: [selected] });
  const missingBeforeMerge = reconcileGithubProjection(
    old,
    observedMissing,
    selected
  );
  expect(missingBeforeMerge).toMatchObject({
    branchesDeleted: true,
    attention: "target",
    branchMergeStatus: "unverified",
    pulls: [selected],
  });
  expect(
    reconcileGithubProjection(missingBeforeMerge, deleted, merged)
  ).toMatchObject({ attention: undefined, pulls: [merged] });
  const afterAbsence = { ...merged, mergedAt: "2026-01-01T00:00:02Z" };
  expect(
    reconcileGithubProjection(missingBeforeMerge, observedMissing, afterAbsence)
  ).toMatchObject({ attention: "identity", pulls: [selected] });
  expect(
    reconcileGithubProjection(deleted, observedMissing, merged)
  ).toMatchObject({ attention: "identity", pulls: [selected] });
  const paused = reconcileGithubProjection(old, observedMissing, "unavailable");
  expect(paused).toMatchObject({
    branchesDeleted: true,
    branchAbsenceVerified: true,
    attention: "grant",
    branchMergeStatus: "unverified",
  });
  expect(reconcileGithubProjection(paused, deleted, merged)).toMatchObject({
    branchesDeleted: true,
    pulls: [merged],
  });
  expect(
    reconcileGithubProjection(paused, deleted, merged).attention
  ).toBeUndefined();
  const rechecked = { ...deleted, branchMissingAt: "2026-01-01T00:00:05.000Z" };
  const stillPaused = reconcileGithubProjection(
    paused,
    rechecked,
    "unavailable"
  );
  expect(stillPaused.branchMissingAt).toBe(observedMissingAt.toISOString());
  expect(
    reconcileGithubProjection(stillPaused, rechecked, afterAbsence)
  ).toMatchObject({ attention: "identity", pulls: [selected] });
  expect(
    reconcileGithubProjection(stillPaused, rechecked, merged).attention
  ).toBeUndefined();
  expect(
    reconcileGithubProjection(stillPaused, rechecked, {
      ...merged,
      mergedAt: "2026-01-01T00:00:01Z",
    }).attention
  ).toBe("target");
  expect(
    reconcileGithubProjection(
      {
        ...reconcileGithubProjection(paused, next, selected),
        attention: "grant",
      },
      deleted,
      merged
    ).attention
  ).toBe("identity");
  expect(reconcileGithubProjection(recreated, deleted, merged)).toMatchObject({
    branchesDeleted: true,
    attention: "identity",
  });
  expect(reconcileGithubProjection(deleted, next, merged)).toEqual(recreated);
  expect(reconcileGithubProjection(recreated, next, merged)).toEqual(recreated);
  const unverified = {
    ...old,
    branchesDeleted: true,
    attention: "grant" as const,
  };
  expect(reconcileGithubProjection(unverified, next, merged)).toEqual({
    ...next,
    pulls: [merged, later],
    selectedPullId: selected.id,
  });
});

const watchedPull: WorkPull = {
  id: "71",
  number: 7,
  url: "https://github.com/acme/app/pull/7",
  base: "main",
  head: "dev",
  headRepositoryId: "22",
  headSha: "old-head",
  state: "open",
  mergedAt: null,
  mergeSha: null,
};
const watchedBranch: WorkDevelopment = {
  kind: "branch",
  repository: "acme/app",
  branch: watchedPull.head,
  branchHeadSha: watchedPull.headSha,
  url: "https://github.com/acme/app/tree/dev",
  branchesDeleted: false,
  pulls: [watchedPull],
  selectedPullId: watchedPull.id,
  version: 2,
};
const earlyMerge: WorkPull = {
  ...watchedPull,
  state: "merged",
  mergedAt: "2026-01-01T00:00:02Z",
  mergeSha: "merge",
};
const absentBranch = {
  ...watchedBranch,
  branchesDeleted: true,
  branchHeadSha: undefined,
  branchMissingAt: "2026-01-01T00:00:03.500Z",
};
const stillAbsent = {
  ...absentBranch,
  branchMissingAt: "2026-01-01T00:00:09.000Z",
};
type BranchRead =
  Parameters<typeof reconcileGithubProjection> extends [
    WorkDevelopment,
    ...infer Read,
  ]
    ? Read
    : never;

const generationCases: {
  readonly name: string;
  readonly reads: readonly BranchRead[];
  readonly result: "merged" | "identity" | "target";
}[] = [
  {
    name: "auto-delete after merge",
    reads: [[absentBranch, earlyMerge]],
    result: "merged",
  },
  {
    name: "same-second merge and absence are inconclusive",
    reads: [
      [absentBranch, { ...earlyMerge, mergedAt: "2026-01-01T00:00:03Z" }],
    ],
    result: "target",
  },
  {
    name: "merge during a poll before its ref read survives a stale PR read",
    reads: [
      [absentBranch, watchedPull],
      [stillAbsent, earlyMerge],
    ],
    result: "merged",
  },
  {
    name: "access returns after a pre-absence merge",
    reads: [
      [absentBranch, "unavailable"],
      [stillAbsent, earlyMerge],
    ],
    result: "merged",
  },
  {
    name: "access hides restoration, a later merge, and another deletion",
    reads: [
      [absentBranch, "unavailable"],
      [stillAbsent, { ...earlyMerge, mergedAt: "2026-01-01T00:00:05Z" }],
    ],
    result: "identity",
  },
  {
    name: "live ref read and merged PR disagree on the head",
    reads: [[watchedBranch, { ...earlyMerge, headSha: "new-head" }]],
    result: "target",
  },
  {
    name: "an unprocessed delete breaks a recreated ref even at the same SHA",
    reads: [[watchedBranch, earlyMerge, new Date("2026-01-01T00:00:01Z")]],
    result: "identity",
  },
  {
    name: "a competing absence publication retains the earlier boundary",
    reads: [
      [absentBranch, watchedPull],
      [stillAbsent, { ...earlyMerge, mergedAt: "2026-01-01T00:00:05Z" }],
    ],
    result: "identity",
  },
  {
    name: "transient PR failure cannot downgrade a verified merge",
    reads: [
      [absentBranch, earlyMerge],
      [stillAbsent, "transient"],
    ],
    result: "merged",
  },
  {
    name: "a normal push can advance the witnessed head while the PR is open",
    reads: [
      [
        { ...watchedBranch, branchHeadSha: "new-head" },
        { ...watchedPull, headSha: "new-head" },
      ],
      [absentBranch, { ...earlyMerge, headSha: "new-head" }],
    ],
    result: "merged",
  },
];

test.each(generationCases)("$name", ({ reads, result }) => {
  const projection = reads.reduce(
    (previous, read) => reconcileGithubProjection(previous, ...read),
    watchedBranch
  );
  expect(projection.attention ?? projection.pulls[0]?.state).toBe(result);
  expect(projection.version).toBe(watchedBranch.version);
});

test("GitHub development URLs preserve full branches and reject noncanonical identities", () => {
  expect(
    githubDevelopmentIdentity("https://github.com/acme/app/tree/dev%2FABC-2")
  ).toEqual({
    kind: "branch",
    owner: "acme",
    repo: "app",
    branch: "dev/ABC-2",
  });
  expect(
    githubDevelopmentIdentity("https://github.com/acme/app/pull/7")
  ).toEqual({
    kind: "pull",
    owner: "acme",
    repo: "app",
    number: 7,
  });
  for (const url of [
    "https://github.com.evil/acme/app/pull/7",
    "https://github.com/acme/app/pull/7/files",
    "https://github.com/acme/app/tree/dev/%2e%2e/topic",
    "https://github.com/acme/app/tree/dev//topic",
    "https://github.com/acme/app/tree/dev/topic.lock",
    "https://github.com/acme/app/tree/dev/%00topic",
    "https://github.com/acme/app/tree/dev/%-junk",
  ]) {
    expect(githubDevelopmentIdentity(url)).toBeNull();
  }
});

test("branch resolution scopes exact open heads to the authorized immutable repository", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const config = {
    id: "1",
    key: Redacted.make(privateKey.export({ type: "pkcs8", format: "pem" })),
  };
  const repo = { id: 22, owner: { login: "Acme" }, name: "app" };
  let branchExists = true;
  let refsAllowed = true;
  let secondPull = false;
  let refResponseAt = 0;
  const branchRef = { ref: "refs/heads/dev/ABC-2", object: { sha: "head" } };
  const pull = (id: number, headRepo = repo, ref = "dev/ABC-2") => ({
    id,
    number: id,
    state: "open",
    merged_at: null,
    merge_commit_sha: "preview",
    head: { ref, repo: headRepo, sha: "head" },
    base: { ref: "main", repo },
  });
  const respond = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    switch (url.pathname) {
      case "/app/installations/42/access_tokens":
        expect(init?.method).toBe("POST");
        return Promise.resolve(Response.json({ token: "fixture" }));
      case "/repos/acme/app":
      case "/repositories/22":
        return Promise.resolve(Response.json(repo));
      case "/repos/Acme/app/git/ref/heads/dev/ABC-2":
        if (!branchExists) {
          return Promise.resolve(new Response(null, { status: 404 }));
        }
        return Promise.resolve(Response.json(branchRef));
      case "/repos/Acme/app/git/matching-refs/heads/dev/ABC-2":
        if (!refsAllowed) {
          return Promise.resolve(new Response(null, { status: 404 }));
        }
        refResponseAt = Date.now();
        return Promise.resolve(
          Response.json([
            { ...branchRef, ref: "refs/heads/dev/ABC-20" },
            ...(branchExists ? [branchRef] : []),
          ])
        );
      case "/repos/Acme/app/pulls":
        expect(url.searchParams.get("head")).toBe("Acme:dev/ABC-2");
        return Promise.resolve(
          Response.json([
            pull(7),
            ...(secondPull ? [pull(10)] : []),
            pull(8, { ...repo, id: 23 }),
            pull(9, repo, "ABC-2"),
          ])
        );
      default:
        throw new Error("Unexpected path");
    }
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const resolve = (repositoryIds: readonly string[], reconcile = false) =>
      resolveGithubDevelopment(
        config,
        "https://api.github.com",
        [{ id: "42", repositoryIds }],
        { kind: "branch", owner: "acme", repo: "app", branch: "dev/ABC-2" },
        reconcile ? "22" : undefined,
        reconcile
      );
    const verified = await Effect.runPromise(resolve(["22"]));
    expect(verified.projection.pulls.map(({ id }) => id)).toEqual(["7"]);
    expect(verified.projection.selectedPullId).toBe("7");
    secondPull = true;
    expect(
      (await Effect.runPromise(resolve(["22"], true))).projection.selectedPullId
    ).toBeNull();
    branchExists = false;
    const missing = (await Effect.runPromise(resolve(["22"], true))).projection;
    expect(missing.branchesDeleted).toBe(true);
    expect(Date.parse(missing.branchMissingAt ?? "")).toBeGreaterThanOrEqual(
      refResponseAt
    );
    expect((await Effect.runPromise(Effect.flip(resolve(["22"]))))._tag).toBe(
      "Forbidden"
    );
    branchExists = true;
    expect(
      (await Effect.runPromise(resolve(["22"], true))).projection
        .branchesDeleted
    ).toBe(false);
    refsAllowed = false;
    expect(
      (await Effect.runPromise(Effect.flip(resolve(["22"], true))))._tag
    ).toBe("Forbidden");
    refsAllowed = true;
    const denied = await Effect.runPromise(Effect.flip(resolve(["23"])));
    expect(denied._tag).toBe("Forbidden");
  } finally {
    fetch.mockRestore();
  }
});

test("Jev can suggest only one of the bounded verified candidates", async () => {
  const candidate = {
    runTitle: "Ship the feature",
    repository: "acme/app",
    branch: "dev",
  };
  const candidates = Array.from({ length: 5 }, (_, index) => ({
    ...candidate,
    id: String(index),
  }));
  const run = (answers: Readonly<Record<string, number>>) => {
    const memory = makeJevMemory((request) => {
      expect(Object.keys(request.questions)).toEqual([
        "candidate_1",
        "candidate_2",
        "candidate_3",
        "candidate_4",
      ]);
      return answers;
    });
    return Effect.runPromise(
      Effect.flatMap(Jev, (jev) =>
        suggestDevelopmentCandidate(
          jev,
          { key: "WORK-1", title: "Ship the feature" },
          candidates
        )
      ).pipe(Effect.provide(memory.layer))
    );
  };
  const scores = {
    candidate_1: 0.99,
    candidate_2: 0.02,
    candidate_3: 0.03,
    candidate_4: 0.04,
  };
  expect(await run({ ...scores, candidate_5: 0.99 })).toBe("0");
  expect(await run({ ...scores, candidate_2: 0.91 })).toBeNull();
});
