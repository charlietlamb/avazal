import { expect } from "bun:test";
import { createHmac } from "node:crypto";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Database } from "@avazal/db/client";
import { githubInstallation } from "@avazal/db/schema";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import { it } from "@avazal/testing/effect-test";
import { Clock, ConfigProvider, Effect, Option } from "effect";
import { apiClient, apiWithoutWorker } from "./api-client";
import { signUpAsOwner } from "./worker/worker-harness";

const SECRET = "fixture-webhook-secret";
const SESSION_ID = "session_01LinkedRoutine";
const SESSION_URL = `https://claude.ai/code/${SESSION_ID}`;
const PR_URL = "https://github.com/northwind/app/pull/7";

const pullRequest = (installationId: number, deliveryId: string) =>
  JSON.stringify({
    action: "opened",
    installation: { id: installationId },
    repository: { id: 77 },
    pull_request: {
      id: 700,
      number: 7,
      state: "open",
      merged: false,
      merged_at: null,
      merge_commit_sha: null,
      html_url: PR_URL,
      title: "Rename Later to Saved",
      body: `Renames the tab.\n\n🤖 Generated with [Claude Code](${SESSION_URL})`,
      head: { ref: "claude/rename", sha: "head-sha", repo: { id: 77 } },
      base: { ref: "main", repo: { id: 77 } },
    },
    deliveryId,
  });

it.live(apiWithoutWorker(), 60_000)("session links", (it) => {
  it.effect(
    "a pull_request webhook with a Claude session link fills the routine run card",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const store = yield* RunStore;
        const { owner } = yield* signUpAsOwner("linked-routine");
        const installationId = 707_001;
        const boundAt = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db.insert(githubInstallation).values({
            id: String(installationId),
            organizationId: owner.organizationId,
            githubOwnerId: "707",
            repositoryIds: ["77"],
            boundAt,
          })
        );
        const runId = AgentRunId.make("arun_linkedroutine000001");
        const created = yield* store.create({
          id: runId,
          organizationId: owner.organizationId,
          requesterUserId: owner.userId,
          connectionId: null,
          access: "routine",
          harness: "claude",
          title: "Rename Later to Saved",
          target: null,
          state: "working",
          externalId: SESSION_ID,
          externalUrl: SESSION_URL,
          source: { _tag: "Direct" },
          bound: false,
          cursor: null,
        });
        expect(Option.isSome(created)).toBe(true);
        yield* store.stop(runId);

        const call = yield* apiClient({ jar: { header: () => "" } }).pipe(
          Effect.withConfigProvider(
            ConfigProvider.fromMap(new Map([["GITHUB_WEBHOOK_SECRET", SECRET]]))
          )
        );
        const deliveryId = "6f0c1f2e-5d0b-4a43-9a51-3b2a7f0e7c11";
        const body = pullRequest(installationId, deliveryId);
        const response = yield* call("/webhooks/github/events", {
          method: "POST",
          headers: {
            "x-github-delivery": deliveryId,
            "x-github-event": "pull_request",
            "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`,
          },
          body,
        });
        expect(response.status).toBe(202);

        const row = Option.getOrThrow(yield* store.row(runId));
        expect(row.state).toBe("done");
        const events = yield* store.events(owner.organizationId, runId, 0);
        const { parts } = foldAll(emptyTranscript, events);
        expect(parts.find((part) => part._tag === "Report")).toMatchObject({
          status: "done",
          summary: "Rename Later to Saved",
          outcomes: [{ label: "Pull request #7", url: PR_URL }],
        });
        expect(parts.find((part) => part._tag === "PullRequest")).toMatchObject(
          { url: PR_URL, number: 7, state: "open" }
        );
      }).pipe(Effect.scoped)
  );
});
