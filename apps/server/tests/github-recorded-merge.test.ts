import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Deferred, Effect, Fiber, Redacted } from "effect";
import {
  fakeRecordedMerge,
  mergeIdentity,
} from "./github-recorded-merge-fixture";

const unavailable = { _tag: "Unavailable" } as const;

describe("GitHub recorded merge resolver", () => {
  let fake: ReturnType<typeof fakeRecordedMerge>;

  beforeEach(() => {
    fake = fakeRecordedMerge();
  });

  afterEach(() => {
    fake.cleanup();
  });

  test("reverifies the stored merge with the enrolled installation and keeps evidence private", async () => {
    const result = await Effect.runPromise(fake.resolve(fake.request));
    expect(result._tag).toBe("Verified");
    if (result._tag !== "Verified") {
      return;
    }
    expect(Redacted.value(result.evidence)).toMatchObject({
      fact: { ...mergeIdentity, pullRequestNumber: 7 },
      authority: {
        actorUserId: fake.request.actorUserId,
        membershipId: "membership",
        projectScope: fake.request.scope.projectScope,
        projectRevision: "current-project-revision",
        grantOwnerId: "owner",
        grantBoundAtMs: Date.parse("2026-01-01T00:00:00.000Z"),
      },
      text: { title: fake.pull.title, body: fake.pull.body },
    });
    expect(JSON.stringify(result)).not.toContain("Private PR");
    expect(fake.providerReads).toEqual([
      "POST /app/installations/42/access_tokens",
      "GET /repositories/77",
      "GET /repos/fixture/repository/pulls/7",
    ]);
    expect(fake.queries).toHaveLength(2);
    for (const { text } of fake.queries) {
      expect(text.startsWith("select ")).toBe(true);
      expect(text).toContain(
        '"member"."organization_id" = "github_merge_fact"."organization_id"'
      );
      expect(text).toContain(
        '"github_installation"."organization_id" = "github_merge_fact"."organization_id"'
      );
      expect(text).toContain(
        '"github_installation"."bound_at" <= "github_merge_fact"."received_at"'
      );
      expect(text).toContain('"github_installation"."repository_ids" ?');
      expect(text).toContain('"member"."user_id" =');
      for (const field of [
        "organization_id",
        "installation_id",
        "repository_id",
        "base_ref",
        "pull_request_id",
        "merge_sha",
      ]) {
        expect(text).toContain(`"github_merge_fact"."${field}" = $`);
      }
    }
  });

  test.each([
    ["workspace", { organizationId: "other" }],
    ["installation", { installationId: "43" }],
    ["repository", { repositoryId: "78" }],
    ["base ref", { baseRef: "other" }],
    ["ref case", { baseRef: "Main" }],
  ] as const)("rejects a selector outside the draft %s without reading", async (_label, change) => {
    const selector = Redacted.make({ ...mergeIdentity, ...change });
    expect(
      await Effect.runPromise(fake.resolve({ ...fake.request, selector }))
    ).toEqual(unavailable);
    expect(fake.queries).toEqual([]);
    expect(fake.providerReads).toEqual([]);
  });

  test("does not fall back to a fact with the same PR identity in another enrolled repo", async () => {
    const repositoryId = "78";
    const request = {
      ...fake.request,
      selector: Redacted.make({ ...mergeIdentity, repositoryId }),
      scope: { ...fake.request.scope, repositoryIds: ["77", repositoryId] },
    };
    expect(await Effect.runPromise(fake.resolve(request))).toEqual(unavailable);
    expect(fake.queries).toHaveLength(1);
    expect(fake.queries[0]?.params).toContain(repositoryId);
    expect(fake.providerReads).toEqual([]);
  });

  test.each([
    "actor",
    "project",
    "membership",
    "enrollment",
    "rebind",
    "missing fact",
  ])("uses the same unavailable outcome for %s without provider I/O", async (reason) => {
    if (reason === "membership") {
      fake.state.membershipId = null;
    } else if (reason === "enrollment") {
      fake.state.repositoryEnrolled = false;
    } else if (reason === "rebind") {
      fake.state.boundAt = "2026-01-03T00:00:00.000Z";
    } else if (reason === "missing fact") {
      fake.state.stored = false;
    }
    const request = {
      ...fake.request,
      actorUserId:
        reason === "actor" ? "other-actor" : fake.request.actorUserId,
      scope: {
        ...fake.request.scope,
        projectScope:
          reason === "project"
            ? "other-project"
            : fake.request.scope.projectScope,
      },
    };
    expect(await Effect.runPromise(fake.resolve(request))).toEqual(unavailable);
    expect(fake.providerReads).toEqual([]);
    if (reason === "actor" || reason === "project") {
      expect(fake.queries).toEqual([]);
    }
  });

  test.each([
    ["stable ID", { id: 771 }],
    ["number", { number: 8 }],
    [
      "base repository",
      {
        base: {
          ...fakeBase(),
          repo: { id: 78, name: "other", owner: { login: "fixture" } },
        },
      },
    ],
    ["base ref", { base: { ...fakeBase(), ref: "other" } }],
    ["merge SHA", { merge_commit_sha: "c".repeat(40) }],
    ["merge time", { merged_at: "2026-01-02T00:00:02.000Z" }],
    ["merge state", { merged: false }],
  ] as const)("rejects drift in provider %s", async (_label, change) => {
    Object.assign(fake.pull, change);
    expect(await Effect.runPromise(fake.resolve(fake.request))).toEqual(
      unavailable
    );
    expect(fake.providerReads).toHaveLength(3);
  });

  test("does not resolve a partial reference set from oversized prose", async () => {
    fake.pull.body = "x".repeat(65_537);
    expect(await Effect.runPromise(fake.resolve(fake.request))).toEqual(
      unavailable
    );
  });

  test.each([
    403, 404, 503,
  ])("does not expose upstream status %i", async (status) => {
    fake.state.status = status;
    expect(await Effect.runPromise(fake.resolve(fake.request))).toEqual(
      unavailable
    );
  });

  test.each([
    ["enrollment revoked", { repositoryEnrolled: false }],
    ["grant rebound", { boundAt: "2026-01-01T00:00:01.000Z" }],
    ["membership replaced", { membershipId: "new-membership" }],
    ["project permission revoked", { projectRevision: null }],
    ["project permission revised", { projectRevision: "new-revision" }],
    ["fact removed", { stored: false }],
  ] as const)("rejects evidence when %s during the provider read", (_label, change) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        const resume = yield* Deferred.make<void>();
        fake.state.beforePull = () =>
          Effect.runPromise(
            Deferred.succeed(started, undefined).pipe(
              Effect.zipRight(Deferred.await(resume))
            )
          );
        const pending = yield* Effect.fork(fake.resolve(fake.request));
        yield* Deferred.await(started);
        Object.assign(fake.state, change);
        yield* Deferred.succeed(resume, undefined);
        expect(yield* Fiber.join(pending)).toEqual(unavailable);
      })
    ));
});

const fakeBase = () => ({
  ref: "main",
  repo: { id: 77, name: "repository", owner: { login: "fixture" } },
});
