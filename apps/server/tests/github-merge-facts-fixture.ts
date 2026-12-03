import { expect } from "bun:test";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { Shipments } from "@avazal/ambient/ports/shipments";
import { Database } from "@avazal/db/client";
import {
  githubDelivery,
  githubInstallation,
  githubMergeFact,
} from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect } from "effect";
import { makeGithubReconciliation } from "../src/worker/github-reconciliation";
import { apiClient } from "./api-client";
import { recordingShipments } from "./recording-shipments";
import { signUpAsOwner } from "./worker/worker-harness";

const SECRET = "fixture-webhook-secret";
export const MERGED_AT = "2026-11-19T00:01:00Z";
export const SHA = "c".repeat(40);
const repo = (id: number) => ({
  id,
  name: `repo-${id}`,
  owner: { login: "fixture" },
});
const defaultPull = (repositoryId: number, merged = true) => ({
  id: repositoryId * 10,
  number: 7,
  state: "closed",
  merged,
  merged_at: merged ? MERGED_AT : null,
  merge_commit_sha: merged ? SHA : null,
  html_url: `https://github.com/fixture/repo-${repositoryId}/pull/7`,
  title: "private title",
  body: "private prose",
  head: { ref: "dev", sha: "a".repeat(40), repo: repo(99) },
  base: {
    ref: repositoryId === 78 ? "release/v2" : "main",
    repo: repo(repositoryId),
  },
});

type Pull = ReturnType<typeof defaultPull>;
export const pull = (id: number, overrides: Partial<Pull> = {}): Pull => ({
  ...defaultPull(id, overrides.merged),
  ...overrides,
});

export const fixture = (
  installation: number,
  mode: {
    factsEnabled?: boolean;
    beforePull?: () => Promise<void>;
    status?: number;
    pull?: (id: number) => Pull;
  } = {}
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
    const readPull = async (id: number, number: number) => {
      await mode.beforePull?.();
      return mode.status
        ? new Response(null, { status: mode.status })
        : Response.json(
            mode.pull?.(id) ??
              pull(id, number === 7 ? {} : { id: id * 10 + 1, number })
          );
    };
    const routes = new Map<string, () => Response | Promise<Response>>(
      [77, 78].flatMap((id) => [
        [`/repositories/${id}`, () => Response.json(repo(id))] as const,
        [`/repos/fixture/repo-${id}/pulls/7`, () => readPull(id, 7)] as const,
        [`/repos/fixture/repo-${id}/pulls/8`, () => readPull(id, 8)] as const,
      ])
    );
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
            return (
              routes.get(pathname)?.() ?? new Response(null, { status: 404 })
            );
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
        ...(mode.factsEnabled === false
          ? []
          : [["GITHUB_MERGE_FACTS_ENABLED", "true"] as const]),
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
        {
          action = "closed",
          event = "pull_request",
          id = crypto.randomUUID(),
          installationId = installation,
          pr = pull(repositoryId),
        }: {
          action?: string;
          event?: string;
          id?: string;
          installationId?: number;
          pr?: Pull;
        } = {}
      ) {
        const body = JSON.stringify({
          action,
          installation: { id: installationId },
          repository: repo(repositoryId),
          pull_request: event === "pull_request" ? pr : undefined,
        });
        const response = yield* call("/webhooks/github/events", {
          method: "POST",
          headers: {
            "x-github-delivery": id,
            "x-github-event": event,
            "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`,
          },
          body,
        });
        expect(response.status).toBe(202);
        return id;
      }),
      updateGrant: (changes: Partial<typeof githubInstallation.$inferInsert>) =>
        Effect.promise(async () => {
          await db
            .update(githubInstallation)
            .set(changes)
            .where(eq(githubInstallation.id, String(installation)));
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
