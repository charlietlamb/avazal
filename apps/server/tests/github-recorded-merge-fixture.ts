import { spyOn } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { schema } from "@avazal/db/schema";
import { drizzle } from "drizzle-orm/node-postgres";
import { Effect, Redacted } from "effect";
import { makeGithubRecordedMergeResolver } from "../src/worker/github-recorded-merge";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const app = {
  id: "1",
  key: Redacted.make(privateKey.export({ type: "pkcs8", format: "pem" })),
};
const repo = { id: 77, name: "repository", owner: { login: "fixture" } };
const boundAt = "2026-01-01T00:00:00.000Z";
const receivedAt = "2026-01-02T00:00:01.000Z";
const mergedAt = "2026-01-02T00:00:00.000Z";

export const mergeIdentity = {
  organizationId: "workspace",
  installationId: "42",
  repositoryId: "77",
  baseRef: "main",
  pullRequestId: "770",
  mergeSha: "a".repeat(40),
};

export const fakeRecordedMerge = () => {
  const db = drizzle({ connection: "postgres://offline.invalid", schema });
  const request = {
    actorUserId: "actor",
    organizationId: mergeIdentity.organizationId,
    selector: Redacted.make(mergeIdentity),
    scope: {
      installationId: mergeIdentity.installationId,
      repositoryIds: [mergeIdentity.repositoryId],
      baseRefs: [mergeIdentity.baseRef],
      projectScope: "draft-project",
    },
  };
  const pull = {
    id: 770,
    number: 7,
    state: "closed",
    merged: true,
    merged_at: mergedAt,
    merge_commit_sha: mergeIdentity.mergeSha,
    base: { ref: mergeIdentity.baseRef, repo },
    head: { ref: "fork-branch", sha: "b".repeat(40), repo: null },
    title: "Private PR title",
    body: "Private PR body",
  };
  const queries: { text: string; params: readonly unknown[] }[] = [];
  const providerReads: string[] = [];
  const state: {
    beforePull?: () => Promise<void>;
    boundAt: string;
    membershipId: string | null;
    projectRevision: string | null;
    repositoryEnrolled: boolean;
    stored: boolean;
    status: number;
  } = {
    boundAt,
    membershipId: "membership",
    projectRevision: "current-project-revision",
    repositoryEnrolled: true,
    stored: true,
    status: 200,
  };
  Object.assign(db.$client, {
    query: ({ text }: { text: string }, params: readonly unknown[]) => {
      queries.push({ text, params });
      const inScope =
        params.includes(request.actorUserId) &&
        Object.values(mergeIdentity).every((value) => params.includes(value));
      const rows =
        inScope &&
        state.stored &&
        state.repositoryEnrolled &&
        state.membershipId &&
        state.boundAt <= receivedAt
          ? [
              [
                mergeIdentity.organizationId,
                mergeIdentity.installationId,
                mergeIdentity.repositoryId,
                mergeIdentity.pullRequestId,
                7,
                mergeIdentity.baseRef,
                mergeIdentity.mergeSha,
                mergedAt,
                receivedAt,
                mergeIdentity.installationId,
                state.boundAt,
                "owner",
                state.membershipId,
                "member",
              ],
            ]
          : [];
      return Promise.resolve({ rows });
    },
  });
  const respond = async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input));
    providerReads.push(`${init?.method} ${pathname}`);
    if (pathname === "/app/installations/42/access_tokens") {
      return Response.json({ token: "fake-installation-token" });
    }
    if (pathname === "/repositories/77") {
      return Response.json(repo);
    }
    if (pathname === "/repos/fixture/repository/pulls/7") {
      await state.beforePull?.();
      return Response.json(pull, { status: state.status });
    }
    throw new Error(`Unexpected fake provider request: ${pathname}`);
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  const resolve = makeGithubRecordedMergeResolver(
    db,
    app,
    "https://offline.invalid",
    (project) =>
      Effect.sync(() =>
        project.organizationId === request.organizationId &&
        project.actorUserId === request.actorUserId &&
        project.projectScope === request.scope.projectScope
          ? state.projectRevision
          : null
      )
  );
  return {
    cleanup: () => fetch.mockRestore(),
    request,
    pull,
    resolve,
    queries,
    providerReads,
    state,
  };
};
