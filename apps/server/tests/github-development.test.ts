import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { suggestDevelopmentCandidate } from "@avazal/ai/services/jev/jev";
import { Jev } from "@avazal/jev/jev";
import { makeJevMemory } from "@avazal/jev/jev-memory";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { Effect, Redacted } from "effect";
import { githubDevelopmentIdentity } from "../src/routes/github-development-identity";
import { resolveGithubDevelopment } from "../src/routes/github-development-provider";
import {
  mergedShipment,
  reconcileGithubProjection,
} from "../src/worker/github-projection";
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
    eligibleMerge(baseline, { ...merged, headRepositoryId: null }, "22", "done")
  ).toBe(true);
  expect(
    eligibleMerge(
      baseline,
      { ...merged, mergedAt: "2026-01-01T00:00:00Z" },
      "22",
      "done"
    )
  ).toBe(false);
});

test("a PR shipment is emitted once, on the transition to merged, in owner/name form", () => {
  const open = {
    id: "71",
    number: 7,
    url: "https://github.com/Acme/app/pull/7",
    base: "main",
    head: "dev",
    headRepositoryId: "22",
    headSha: "head",
    state: "open" as const,
    mergedAt: null,
    mergeSha: null,
  };
  const merged = {
    ...open,
    state: "merged" as const,
    mergedAt: "2026-01-01T00:00:00Z",
    mergeSha: "merged",
  };
  const before = {
    kind: "pull" as const,
    repository: "acme/app",
    branch: "dev",
    url: open.url,
    branchesDeleted: false,
    version: 2,
    pulls: [open],
    selectedPullId: open.id,
  };
  const after = { ...before, pulls: [merged] };
  const now = new Date("2026-01-02T00:00:00Z");
  expect(mergedShipment(before, after, now)).toEqual({
    _tag: "PullMerged",
    repo: "Acme/app",
    number: 7,
    url: open.url,
    mergedAt: new Date("2026-01-01T00:00:00Z"),
  });
  expect(mergedShipment(after, after, now)).toBeUndefined();
  expect(mergedShipment(before, before, now)).toBeUndefined();
  expect(
    mergedShipment(before, { ...after, selectedPullId: null }, now)
  ).toBeUndefined();
  expect(mergedShipment(null, after, now)).toMatchObject({
    _tag: "PullMerged",
  });
  expect(
    mergedShipment(
      before,
      { ...after, pulls: [{ ...merged, mergedAt: null }] },
      now
    )
  ).toMatchObject({ mergedAt: now });
});

test("reconciliation retains the exact selected PR and pauses a changed target or deleted branch", () => {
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
    ...old,
    attention: undefined,
    pulls: [merged],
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
  expect(reconcileGithubProjection(old, deleted, merged)).toMatchObject({
    branchesDeleted: true,
    branchAbsenceVerified: true,
    selectedPullId: selected.id,
    pulls: [merged],
  });
  expect(
    reconcileGithubProjection(old, deleted, {
      ...merged,
      base: "release",
    })
  ).toMatchObject({ branchesDeleted: true, pulls: [selected] });
  const missingBeforeMerge = reconcileGithubProjection(old, deleted, selected);
  expect(missingBeforeMerge).toMatchObject({
    branchesDeleted: true,
    attention: "identity",
    pulls: [selected],
  });
  expect(
    reconcileGithubProjection(missingBeforeMerge, deleted, merged)
  ).toMatchObject({ attention: undefined, pulls: [merged] });
  expect(reconcileGithubProjection(deleted, deleted, merged)).toMatchObject({
    attention: undefined,
    pulls: [merged],
  });
  const paused = reconcileGithubProjection(old, deleted, "unavailable");
  expect(paused).toMatchObject({
    branchesDeleted: true,
    branchAbsenceVerified: true,
    attention: "grant",
  });
  expect(reconcileGithubProjection(paused, deleted, merged)).toMatchObject({
    branchesDeleted: true,
    pulls: [merged],
  });
  expect(
    reconcileGithubProjection(paused, deleted, merged).attention
  ).toBeUndefined();
  expect(
    reconcileGithubProjection(
      {
        ...reconcileGithubProjection(paused, next, selected),
        attention: "grant",
      },
      deleted,
      merged
    ).attention
  ).toBeUndefined();
  const recreated = reconcileGithubProjection(deleted, next, later);
  expect(recreated).toMatchObject({
    branchesDeleted: false,
    attention: "identity",
    selectedPullId: selected.id,
  });
  expect(reconcileGithubProjection(recreated, next, later)).toEqual(recreated);
  const unverified = {
    ...old,
    branchesDeleted: true,
    attention: "grant" as const,
  };
  expect(reconcileGithubProjection(unverified, next, merged)).toEqual({
    ...old,
    attention: undefined,
    pulls: [merged],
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
};
const replacement = { ...earlyMerge, number: 8, id: "72" };
const recreatedBranch = {
  ...watchedBranch,
  pulls: [replacement],
  selectedPullId: replacement.id,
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
  readonly result: "merged" | "identity" | "open";
  readonly url?: string;
}[] = [
  {
    name: "auto-delete after merge",
    reads: [[absentBranch, earlyMerge]],
    result: "merged",
  },
  {
    name: "a same-second merge needs no comparison with branch absence",
    reads: [
      [absentBranch, { ...earlyMerge, mergedAt: "2026-01-01T00:00:03Z" }],
    ],
    result: "merged",
  },
  {
    name: "merge during a poll before its ref read survives a stale PR read",
    reads: [
      [absentBranch, watchedPull],
      [absentBranch, earlyMerge],
    ],
    result: "merged",
  },
  {
    name: "access returns after a pre-absence merge",
    reads: [
      [absentBranch, "unavailable"],
      [absentBranch, earlyMerge],
    ],
    result: "merged",
  },
  {
    name: "access hides restoration and a different PR merges before another deletion",
    reads: [
      [absentBranch, "unavailable"],
      [absentBranch, replacement],
    ],
    result: "identity",
  },
  {
    name: "the branch advances after the selected PR merges",
    reads: [
      [
        watchedBranch,
        { ...earlyMerge, headSha: "new-head", headRepositoryId: null },
      ],
    ],
    result: "merged",
  },
  {
    name: "an unprocessed delete breaks a recreated ref even at the same SHA",
    reads: [[recreatedBranch, replacement, new Date("2026-01-01T00:00:01Z")]],
    result: "identity",
  },
  {
    name: "a competing absence publication preserves the original selection",
    reads: [
      [absentBranch, watchedPull],
      [recreatedBranch, replacement],
    ],
    result: "identity",
  },
  {
    name: "transient PR failure cannot downgrade a verified merge",
    reads: [
      [absentBranch, earlyMerge],
      [absentBranch, "transient"],
    ],
    result: "merged",
  },
  {
    name: "a transient PR detail failure does not veto a subsequent merge at the new head",
    reads: [
      [
        { ...watchedBranch, pulls: [{ ...watchedPull, headSha: "new-head" }] },
        "transient",
      ],
      [absentBranch, { ...earlyMerge, headSha: "new-head" }],
    ],
    result: "merged",
  },
  {
    name: "a delete delivery cannot veto an already-selected PR merge after recreation",
    reads: [[recreatedBranch, earlyMerge, new Date("2026-01-01T00:00:01Z")]],
    result: "merged",
  },
  {
    name: "the same selected PR still counts when it merges after access hid restoration",
    reads: [
      [absentBranch, "unavailable"],
      [recreatedBranch, { ...earlyMerge, mergedAt: "2026-01-01T00:00:05Z" }],
    ],
    result: "merged",
  },
  {
    name: "an isolated transient failure does not publish a new state",
    reads: [[absentBranch, "transient"]],
    result: "open",
  },
  {
    name: "a merged PR refreshes the renamed repository's branch URL",
    reads: [
      [
        {
          ...absentBranch,
          repository: "acme/renamed",
          url: "https://github.com/acme/renamed/tree/dev",
        },
        { ...earlyMerge, url: "https://github.com/acme/renamed/pull/7" },
      ],
    ],
    result: "merged",
    url: "https://github.com/acme/renamed/tree/dev",
  },
  {
    name: "the exact merged PR refreshes the canonical URL even when the branch lookup is denied",
    reads: [
      [
        "unavailable",
        { ...earlyMerge, url: "https://github.com/acme/renamed/pull/7" },
      ],
    ],
    result: "merged",
    url: "https://github.com/acme/renamed/tree/dev",
  },
];

test.each(generationCases)("$name", ({ reads, result, url }) => {
  const projection = reads.reduce(
    (previous, read) => reconcileGithubProjection(previous, ...read),
    watchedBranch
  );
  expect(projection.attention ?? projection.pulls[0]?.state).toBe(result);
  expect(projection.version).toBe(watchedBranch.version);
  expect(projection.selectedPullId).toBe(watchedPull.id);
  expect(projection.url).toBe(url ?? watchedBranch.url);
  if (result === "open") {
    expect(projection).toBe(watchedBranch);
  }
});

const waitingForPull = {
  ...watchedBranch,
  selectedPullId: null,
  pulls: [],
};
const linkedAt = new Date("2026-01-01T00:00:00Z");
const recreatedAt = new Date("2026-01-01T00:00:01Z");
const candidate = {
  ...watchedPull,
  createdAt: "2026-01-01T00:00:02Z",
};
const candidateRead = {
  ...watchedBranch,
  pulls: [candidate],
};
const preExisting = {
  ...candidate,
  id: "72",
  number: 8,
  createdAt: "2025-12-31T23:59:59Z",
};

test.each([
  {
    name: "rejects a candidate that predates the link",
    read: {
      ...candidateRead,
      pulls: [{ ...candidate, createdAt: "2025-12-31T23:59:59Z" }],
    },
    generation: { linkedAt, descendant: true },
    expected: null,
  },
  {
    name: "selects a new PR in the linked generation",
    read: candidateRead,
    generation: { linkedAt, descendant: true },
    expected: candidate.id,
  },
  {
    name: "selects the sole eligible PR when GitHub returns multiple open PRs",
    read: {
      ...candidateRead,
      selectedPullId: null,
      pulls: [preExisting, candidate],
    },
    generation: { linkedAt, descendant: true },
    expected: candidate.id,
  },
  {
    name: "rejects a replacement even before the delete delivery arrives at the same SHA",
    read: candidateRead,
    generation: { linkedAt, descendant: true, branchCreatedAt: recreatedAt },
    expected: null,
  },
  {
    name: "branch creation, link and PR creation in the same GitHub second are eligible",
    read: {
      ...candidateRead,
      pulls: [{ ...candidate, createdAt: linkedAt.toISOString() }],
    },
    generation: {
      linkedAt: new Date(linkedAt.getTime() + 750),
      descendant: true,
      branchCreatedAt: linkedAt,
    },
    expected: candidate.id,
  },
])("$name", ({ read, generation, expected }) => {
  const result = reconcileGithubProjection(
    waitingForPull,
    read,
    undefined,
    undefined,
    generation
  );
  expect(result.selectedPullId).toBe(expected);
  expect(result.branchAbsenceVerified).toBeUndefined();
  expect(result.attention).toBeUndefined();
});

test("an observed dispute remains sticky after branch activity changes", () => {
  const watched = reconcileGithubProjection(
    waitingForPull,
    candidateRead,
    undefined,
    undefined,
    { linkedAt, descendant: true }
  );
  const disputed = reconcileGithubProjection(
    watched,
    candidateRead,
    { ...candidate, ...earlyMerge },
    undefined,
    { linkedAt, branchCreatedAt: recreatedAt, selectedDescendant: true }
  );
  expect(disputed.attention).toBeUndefined();
  expect(disputed.pulls[0]?.state).toBe("open");
  expect(disputed.selectedPullId).toBeNull();
  expect(disputed.selectionDisputed).toBe(true);
  expect(disputed.branchAbsenceVerified).toBeUndefined();
  const confirmed = reconcileGithubProjection(
    disputed,
    candidateRead,
    { ...candidate, ...earlyMerge },
    undefined,
    { linkedAt, descendant: true, selectedDescendant: true }
  );
  expect(confirmed.pulls[0]?.state).toBe("open");
  expect(confirmed.selectionDisputed).toBe(true);
  expect(confirmed.selectedPullId).toBeNull();
  expect(confirmed.attention).toBeUndefined();
});

test.each([
  {
    name: "late generation evidence invalidates an automatic selection",
    creation: recreatedAt,
    expected: { selectionDisputed: true, selectedPullId: null },
  },
  {
    name: "a confirmed delete disqualifies a same-second replacement",
    creation: linkedAt,
    expected: { selectionDisputed: true, selectedPullId: null },
  },
  {
    name: "a later recreation cannot veto the same-generation selected PR merge",
    creation: new Date("2026-01-01T00:00:03Z"),
    expected: { attention: undefined, selectedPullId: candidate.id },
  },
])("$name", ({ creation, expected }) => {
  const watched = reconcileGithubProjection(
    waitingForPull,
    candidateRead,
    undefined,
    undefined,
    { linkedAt, descendant: true }
  );
  const merged = reconcileGithubProjection(
    watched,
    absentBranch,
    { ...candidate, ...earlyMerge },
    recreatedAt,
    {
      linkedAt,
      branchCreatedAt: creation,
      branchCreationId: 2,
      selectedDescendant: true,
    }
  );
  expect(merged).toMatchObject(expected);
});

test("an automatic selection is disputed if its exact PR no longer descends from the linked head", () => {
  const watched = reconcileGithubProjection(
    waitingForPull,
    candidateRead,
    undefined,
    undefined,
    { linkedAt, descendant: true }
  );
  const merged = reconcileGithubProjection(
    watched,
    candidateRead,
    { ...candidate, ...earlyMerge },
    undefined,
    { linkedAt, selectedDescendant: false }
  );
  expect(merged).toMatchObject({
    selectionDisputed: true,
    selectedPullId: null,
  });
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
  const creation = "2026-01-01T00:00:00Z";
  const branchRef = { ref: "refs/heads/dev/ABC-2", object: { sha: "head" } };
  const pull = (id: number, headRepo = repo, ref = "dev/ABC-2") => ({
    id,
    number: id,
    state: "open",
    created_at: creation,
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
      case "/repos/Acme/app/activity":
        expect(url.searchParams.get("ref")).toBe(branchRef.ref);
        expect(url.searchParams.get("activity_type")).toBe("branch_creation");
        return Promise.resolve(
          Response.json([{ id: 12, ref: branchRef.ref, timestamp: creation }])
        );
      case "/repos/Acme/app/compare/linked...head":
        return Promise.resolve(Response.json({ status: "ahead" }));
      case "/repos/Acme/app/compare/unrelated...head":
        return Promise.resolve(Response.json({ status: "diverged" }));
      default:
        throw new Error("Unexpected path");
    }
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const resolve = (
      repositoryIds: readonly string[],
      reconcile = false,
      linkedHead?: string
    ) =>
      resolveGithubDevelopment(
        config,
        "https://api.github.com",
        [{ id: "42", repositoryIds }],
        { kind: "branch", owner: "acme", repo: "app", branch: "dev/ABC-2" },
        reconcile ? "22" : undefined,
        reconcile,
        reconcile,
        linkedHead
      );
    const verified = await Effect.runPromise(resolve(["22"]));
    expect(verified.projection.pulls.map(({ id }) => id)).toEqual(["7"]);
    expect(verified.projection.selectedPullId).toBe("7");
    expect(verified.projection.pulls[0]?.createdAt).toBe(creation);
    expect(
      (await Effect.runPromise(resolve(["22"], true))).branchCreatedAt
    ).toEqual(new Date(creation));
    expect(
      await Effect.runPromise(resolve(["22"], true, "linked"))
    ).toMatchObject({
      branchCreationId: 12,
      descendant: true,
    });
    expect(
      await Effect.runPromise(resolve(["22"], true, "unrelated"))
    ).toMatchObject({
      descendant: false,
    });
    secondPull = true;
    expect(
      (await Effect.runPromise(resolve(["22"], true))).projection.selectedPullId
    ).toBeNull();
    branchExists = false;
    const missing = (await Effect.runPromise(resolve(["22"], true))).projection;
    expect(missing.branchesDeleted).toBe(true);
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
