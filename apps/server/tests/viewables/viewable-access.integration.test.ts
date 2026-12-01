import { expect } from "bun:test";
import {
  ArtifactRows,
  ArtifactRowsLive,
} from "@avazal/agents/repositories/artifact-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Auth } from "@avazal/auth";
import { ArtifactId } from "@avazal/schema/agents/runs/artifacts";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { artifactItemPath } from "@avazal/schema/api/agents/artifacts";
import {
  sharedViewablePath,
  viewableAccessPath,
  viewableResetPath,
} from "@avazal/schema/api/viewables";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import { authSession, signUpAndOpen } from "../worker/worker-harness";

const TITLE = "Pricing teardown";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    if (Option.isNone(opened)) {
      return yield* Effect.die("no workspace opened");
    }
    return { home: opened.value, call: yield* apiClient(session) };
  });

const teammateOf = (owner: Member, email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    if (Option.isNone(opened)) {
      return yield* Effect.die("no workspace opened");
    }
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: {
          userId: opened.value.userId,
          organizationId: owner.organizationId,
          role: "member",
        },
      })
    );
    yield* Effect.promise(() =>
      session.post("/api/auth/organization/set-active", {
        organizationId: owner.organizationId,
      })
    );
    return yield* apiClient(session);
  });

const ownedArtifact = (owner: Member, slug: string) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const rows = yield* ArtifactRows;
    const run = {
      id: AgentRunId.make(`arun_${slug}`),
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "key" as const,
      harness: "claude",
      title: "Pricing",
      target: null,
      state: "working" as const,
      externalId: null,
      externalUrl: null,
      source: { _tag: "Direct" as const },
      bound: false,
      cursor: null,
    };
    yield* store.create(run);
    const id = ArtifactId.make(`aart_${slug.replaceAll("_", "")}`);
    yield* rows.insert({
      id,
      organizationId: owner.organizationId,
      runId: run.id,
      ownerId: owner.userId,
      visibility: "private",
      conversationId: null,
      threadRootId: null,
      kind: "report",
      title: TITLE,
      items: [{ name: "report.md", mimeType: "text/markdown", size: 10 }],
      createdAt: new Date(),
    });
    return id;
  }).pipe(Effect.provide(ArtifactRowsLive));

const signedOut = apiClient({ jar: { header: () => "" } });

const levelOf = (call: ApiCall, id: string) =>
  Effect.map(call(viewableAccessPath(id)), (response) => ({
    status: response.status,
    level: (response.body as { level?: string } | undefined)?.level,
    levels: (response.body as { levels?: string[] } | undefined)?.levels,
  }));

const setLevel = (call: ApiCall, id: string, level: string) =>
  call(viewableAccessPath(id), {
    method: "PUT",
    body: JSON.stringify({ level }),
  });

const tokenOf = (body: unknown) =>
  (body as { share: { token: string } | null }).share?.token ?? "";

it.live(ApiHarness, 120_000)("viewable access", (it) => {
  it.effect(
    "a new agent artifact is Just me: only its owner can read, list or share it",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@viewable-private.test");
        const mate = yield* teammateOf(
          owner.home,
          "mate@viewable-private.test"
        );
        const outsider = yield* signedUp("out@viewable-private.test");
        const id = yield* ownedArtifact(owner.home, "viewable_private");

        expect(yield* levelOf(owner.call, id)).toEqual({
          status: 200,
          level: "private",
          levels: ["private", "org", "public"],
        });
        for (const call of [mate, outsider.call]) {
          const access = yield* call(viewableAccessPath(id));
          const item = yield* call(artifactItemPath(id, 0));
          const shared = yield* setLevel(call, id, "public");
          expect([access.status, item.status, shared.status]).toEqual([
            404, 404, 404,
          ]);
          expect(JSON.stringify(access.body ?? "")).not.toContain(TITLE);
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Org opens it to teammates, who cannot take it back to Just me",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@viewable-org.test");
        const mate = yield* teammateOf(owner.home, "mate@viewable-org.test");
        const id = yield* ownedArtifact(owner.home, "viewable_org");

        expect((yield* setLevel(owner.call, id, "org")).status).toBe(200);
        expect(yield* levelOf(mate, id)).toEqual({
          status: 200,
          level: "org",
          levels: ["org", "public"],
        });
        expect((yield* setLevel(mate, id, "private")).status).toBe(403);

        expect((yield* setLevel(owner.call, id, "private")).status).toBe(200);
        expect((yield* mate(viewableAccessPath(id))).status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Public reads signed out until it is reset or left, and a dead link names nothing",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@viewable-public.test");
        const id = yield* ownedArtifact(owner.home, "viewable_public");
        const visitor = yield* signedOut;

        const published = yield* setLevel(owner.call, id, "public");
        const first = tokenOf(published.body);
        const opened = yield* visitor(sharedViewablePath(first as never));
        expect(opened.status).toBe(200);
        expect(opened.body).toMatchObject({
          author: expect.any(String),
          workspace: expect.any(String),
          content: { _tag: "Artifact", title: TITLE },
        });

        const reset = yield* owner.call(viewableResetPath(id), {
          method: "POST",
        });
        const second = tokenOf(reset.body);
        expect(second).not.toBe(first);
        const dead = yield* visitor(sharedViewablePath(first as never));
        expect(dead.status).toBe(404);
        expect(JSON.stringify(dead.body ?? "")).not.toContain(TITLE);
        expect(
          (yield* visitor(sharedViewablePath(second as never))).status
        ).toBe(200);

        expect((yield* setLevel(owner.call, id, "org")).status).toBe(200);
        expect(
          (yield* visitor(sharedViewablePath(second as never))).status
        ).toBe(404);
        expect(
          (yield* owner.call(viewableResetPath(id), { method: "POST" })).status
        ).toBe(404);
      }).pipe(Effect.scoped)
  );
});
