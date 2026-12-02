import { expect } from "bun:test";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { Shipments } from "@avazal/ambient/ports/shipments";
import { Database } from "@avazal/db/client";
import {
  githubDelivery,
  githubInstallation,
  githubMergeFact,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect } from "effect";
import { makeGithubReconciliation } from "../src/worker/github-reconciliation";
import { apiClient, apiWithoutWorker } from "./api-client";
import { recordingShipments } from "./recording-shipments";
import { signUpAsOwner } from "./worker/worker-harness";

const SECRET = "fixture-webhook-secret";
const MERGED_AT = "2026-11-19T00:01:00Z";
const SHA = "c".repeat(40);
const repo = (id: number) => ({
  id,
  name: `repo-${id}`,
  owner: { login: "fixture" },
});
const pull = (repositoryId: number, overrides = {}) => ({
  id: repositoryId * 10,
  number: 7,
  state: "closed",
  merged: true,
  merged_at: MERGED_AT,
  merge_commit_sha: SHA,
  title: "private title",
  body: "private prose",
  head: { ref: "dev", sha: "a".repeat(40), repo: repo(99) },
  base: { ref: "main", repo: repo(repositoryId) },
  ...overrides,
});

const fixture = (
  installation: number,
  mode: { status?: number; mismatched?: boolean } = {}
) =>
  Effect.gen(function* () {
    const { owner } = yield* signUpAsOwner(`github-facts-${installation}`);
    const { organizationId } = owner;
    const db = yield* Database;
    yield* Effect.promise(() =>
      db.insert(githubInstallation).values({
        id: String(installation),
        organizationId,
        githubOwnerId: "42",
        repositoryIds: ["77", "78"],
        boundAt: new Date("2026-11-01"),
      })
    );

    const reads: string[] = [];
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port: 0,
          fetch: (request) => {
            const { pathname } = new URL(request.url);
            reads.push(pathname);
            if (
              pathname === `/app/installations/${installation}/access_tokens` &&
              request.method === "POST"
            ) {
              return Response.json({ token: "fixture" });
            }
            if (request.headers.get("authorization") !== "Bearer fixture") {
              return new Response(null, { status: 401 });
            }
            for (const id of [77, 78]) {
              if (pathname === `/repositories/${id}`) {
                return Response.json(repo(id));
              }
              if (pathname === `/repos/fixture/repo-${id}/pulls/7`) {
                return mode.status
                  ? new Response(null, { status: mode.status })
                  : Response.json(
                      pull(id, mode.mismatched ? { id: 9090 } : {})
                    );
              }
            }
            return new Response(null, { status: 404 });
          },
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const config = ConfigProvider.fromMap(
      new Map([
        ["GITHUB_APP_ID", "1"],
        ["GITHUB_APP_SLUG", "fixture"],
        [
          "GITHUB_APP_PRIVATE_KEY",
          privateKey.export({ type: "pkcs8", format: "pem" }),
        ],
        ["GITHUB_API_ORIGIN", server.url.origin],
        ["GITHUB_WEBHOOK_SECRET", SECRET],
      ])
    );
    const call = yield* apiClient({ jar: { header: () => "" } }).pipe(
      Effect.withConfigProvider(config)
    );
    const worker = yield* makeGithubReconciliation.pipe(
      Effect.provideService(Shipments, (yield* recordingShipments).shipments),
      Effect.withConfigProvider(config)
    );
    return {
      worker,
      db,
      organizationId,
      reads,
      send: Effect.fnUntraced(function* (
        repositoryId: number,
        pr = pull(repositoryId),
        installationId = installation
      ) {
        const id = crypto.randomUUID();
        const body = JSON.stringify({
          action: "closed",
          installation: { id: installationId },
          repository: repo(repositoryId),
          pull_request: pr,
        });
        const response = yield* call("/webhooks/github/events", {
          method: "POST",
          headers: {
            "x-github-delivery": id,
            "x-github-event": "pull_request",
            "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`,
          },
          body,
        });
        expect(response.status).toBe(202);
        return id;
      }),
      read: Effect.promise(() =>
        db
          .select()
          .from(githubMergeFact)
          .where(eq(githubMergeFact.organizationId, organizationId))
          .orderBy(githubMergeFact.repositoryId)
      ),
      inbox: (id: string) =>
        Effect.promise(
          async () =>
            (
              await db
                .select()
                .from(githubDelivery)
                .where(eq(githubDelivery.id, id))
            )[0]
        ),
    };
  });

it.live(apiWithoutWorker(), 60_000)("GitHub merge facts", (it) => {
  it.effect(
    "records a signed fork merge once without linking a task or confusing PR numbers across base repositories",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture(701_001);
          const first = yield* f.send(77);
          const duplicate = yield* f.send(77);
          const otherRepository = yield* f.send(78);
          const concurrentDuplicate = yield* f.send(78);
          expect(yield* f.read).toEqual([]);
          yield* f.worker.process(first);
          const delivery = yield* f.inbox(first);
          expect(delivery?.reconciledAt).toBeInstanceOf(Date);
          expect(yield* f.read).toEqual([
            {
              organizationId: f.organizationId,
              installationId: "701001",
              repositoryId: "77",
              pullRequestId: "770",
              pullRequestNumber: 7,
              baseRef: "main",
              mergeSha: SHA,
              mergedAt: new Date(MERGED_AT),
              receivedAt: delivery?.receivedAt,
            },
          ]);
          yield* Effect.all(
            [
              f.worker.process(duplicate),
              f.worker.process(otherRepository),
              f.worker.process(concurrentDuplicate),
            ],
            { concurrency: 3 }
          );
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770", "780"]);
          expect(
            f.reads.filter((path) => path.endsWith("/repo-77/pulls/7"))
          ).toHaveLength(1);
          expect(f.reads).not.toContain("/repositories/99");
        })
      )
  );

  it.effect(
    "ignores unmerged closes, unknown installations, unapproved repos, and inconsistent base identity",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture(701_002);
          const ids = yield* Effect.all([
            f.send(77, pull(77, { merged: false })),
            f.send(77, pull(77), 999),
            f.send(99),
            f.send(77, pull(78)),
          ]);
          yield* Effect.forEach(ids, f.worker.process);
          expect(yield* f.read).toEqual([]);
          expect(f.reads).toEqual([]);
          for (const id of ids) {
            expect((yield* f.inbox(id))?.reconciledAt).toBeInstanceOf(Date);
          }
        })
      )
  );

  it.effect(
    "retries a transient GitHub failure and refuses mismatched or revoked authoritative reads",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const mode: { status?: number; mismatched?: boolean } = {
            status: 503,
          };
          const f = yield* fixture(701_003, mode);
          const retry = yield* f.send(77);
          expect((yield* Effect.either(f.worker.process(retry)))._tag).toBe(
            "Left"
          );
          expect((yield* f.inbox(retry))?.reconciledAt).toBeNull();
          expect(yield* f.read).toEqual([]);
          mode.status = undefined;
          yield* Effect.promise(() =>
            f.db
              .update(githubDelivery)
              .set({ dueAt: new Date(0) })
              .where(eq(githubDelivery.id, retry))
          );
          yield* f.worker.process(retry);
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770"]);
          mode.mismatched = true;
          const mismatch = yield* f.send(78);
          yield* f.worker.process(mismatch);
          expect((yield* f.inbox(mismatch))?.reconciledAt).toBeInstanceOf(Date);
          mode.status = 403;
          const revoked = yield* f.send(78);
          yield* f.worker.process(revoked);
          expect((yield* f.inbox(revoked))?.reconciledAt).toBeInstanceOf(Date);
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770"]);
        })
      )
  );
});
