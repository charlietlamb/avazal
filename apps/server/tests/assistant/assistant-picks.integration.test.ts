import { expect } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { githubInstallation, user } from "@avazal/db/schema";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import {
  FAKE_LINEAR_USERS,
  type FakeLinearUser,
} from "@avazal/fakes/linear/linear-fake-state";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { AssistantPicks } from "../../src/assistant/assistant-intents";
import { AssistantPicksLive } from "../../src/assistant/assistant-picks";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { signUpAsOwner } from "../worker/worker-harness";

const ScriptedKeysLive = ConnectionsLive.pipe(
  Layer.provide(
    HarnessesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true })
        )
      )
    )
  ),
  Layer.provide(FetchHttpClient.layer)
);

const sharedKey = (member: Member) =>
  Effect.flatMap(Connections, (keys) =>
    keys.connect(member, {
      _tag: "PasteKey",
      key: "fake_e2e_key_1234",
      shared: true,
    })
  ).pipe(Effect.orDie, Effect.provide(ScriptedKeysLive));

const ACCESS_TOKENS = /^\/app\/installations\/(.+)\/access_tokens$/;

const REPOS: Readonly<
  Record<string, { readonly id: number; readonly name: string }>
> = {
  "tok-picks-a": { id: 101, name: "app" },
  "tok-picks-b": { id: 202, name: "secret" },
};

const PULLS: Readonly<Record<string, unknown>> = {
  "/repos/acme/app/pulls": [{ number: 7, title: "Retry webhooks" }],
  "/repos/acme/secret/pulls": [{ number: 9, title: "Another org's fix" }],
};

const fakeGithub = Effect.acquireRelease(
  Effect.sync(() =>
    Bun.serve({
      port: 0,
      fetch: (request) => {
        const url = new URL(request.url);
        const token =
          request.headers.get("authorization")?.split(" ").at(-1) ?? "";
        const installed = url.pathname.match(ACCESS_TOKENS);
        if (installed) {
          return Response.json({ token: `tok-${installed[1]}` });
        }
        if (url.pathname === "/installation/repositories") {
          const repo = REPOS[token];
          return Response.json({
            repositories:
              repo === undefined ? [] : [{ ...repo, owner: { login: "acme" } }],
          });
        }
        if (url.pathname.endsWith("/branches")) {
          return Response.json([]);
        }
        const pulls = PULLS[url.pathname];
        return pulls === undefined
          ? new Response(null, { status: 404 })
          : Response.json(pulls);
      },
    })
  ),
  (server) => Effect.promise(() => server.stop(true))
);

const memberIn = (slug: string, installation: string, repositoryId: number) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { owner } = yield* signUpAsOwner(slug);
    const member = yield* Effect.flatMap(Membership, (membership) =>
      membership.lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
    ).pipe(Effect.flatten, Effect.orDie, Effect.provide(MembershipLive));
    yield* Effect.promise(() =>
      db.insert(githubInstallation).values({
        id: installation,
        organizationId: owner.organizationId,
        githubOwnerId: `owner-${slug}`,
        repositoryIds: [String(repositoryId)],
        boundAt: new Date(),
      })
    );
    const [profile] = yield* Effect.promise(() =>
      db
        .select({ email: user.email, name: user.name })
        .from(user)
        .where(eq(user.id, owner.userId))
    );
    const linearUser: FakeLinearUser = {
      id: crypto.randomUUID(),
      name: profile?.name ?? slug,
      email: profile?.email ?? "",
      avatarUrl: null,
    };
    return { member, owner, linearUser };
  });

const picksFor = (origin: string) =>
  Effect.provide(AssistantPicks, Layer.fresh(AssistantPicksLive)).pipe(
    Effect.withConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["GITHUB_APP_ID", "1"],
          ["GITHUB_APP_SLUG", "fixture"],
          [
            "GITHUB_APP_PRIVATE_KEY",
            generateKeyPairSync("rsa", {
              modulusLength: 2048,
            }).privateKey.export({ type: "pkcs8", format: "pem" }),
          ],
          ["GITHUB_API_ORIGIN", origin],
        ])
      )
    )
  );

const labels = (
  options: readonly { readonly text: { readonly text: string } }[]
) => options.map(({ text }) => text.text);

it.live(ChatApiHarness, 90_000)("AssistantPicks", (it) => {
  it.effect(
    "B3 the shortcut's picks are the member's own agents, open Linear issues and open PRs, and never another workspace's",
    () =>
      Effect.gen(function* () {
        const github = yield* fakeGithub;
        const linear = yield* LinearFake;
        const a = yield* memberIn("picks-a", "picks-a", 101);
        const b = yield* memberIn("picks-b", "picks-b", 202);
        const keyA = yield* sharedKey(a.member);
        const keyB = yield* sharedKey(b.member);
        const open = linear.addIssue({
          title: "Exports crash on empty rows",
          assignee: a.linearUser,
        });
        linear.addIssue({
          title: "Already fixed",
          assignee: a.linearUser,
          state: "Done",
        });
        linear.addIssue({
          title: "Someone else's",
          assignee: FAKE_LINEAR_USERS.bob,
        });
        yield* (yield* LinearConnections).connect({
          code: linear.grantCode(),
          organizationId: a.owner.organizationId,
          redirectUri: "http://localhost:3005/linear/callback",
          userId: a.owner.userId,
        });
        const ref = {
          source: "chat" as const,
          conversationId: toConversationId("chcv_picks"),
          id: toExternalId("1.000001"),
        };
        const picks = yield* picksFor(`http://127.0.0.1:${github.port}`);
        const mine = yield* picks.forAsk(a.member, ref);
        const theirs = yield* picks.forAsk(b.member, ref);

        expect(labels(mine.ships)).toEqual([
          "PR #7 · Retry webhooks",
          `${open.identifier} · Exports crash on empty rows`,
        ]);
        expect(labels(mine.issues)).toEqual([
          `${open.identifier} · Exports crash on empty rows`,
        ]);
        expect(JSON.parse(mine.ships[0]?.value ?? "")).toEqual({
          _tag: "PullRequest",
          url: "https://github.com/acme/app/pull/7",
        });
        expect(JSON.parse(mine.issues[0]?.value ?? "")).toEqual({
          _tag: "Issue",
          objectRef: {
            _tag: "LinearIssue",
            workspace: linear.workspace.urlKey,
            identifier: open.identifier,
          },
        });
        expect(labels(theirs.ships)).toEqual(["PR #9 · Another org's fix"]);
        expect(theirs.issues).toEqual([]);
        const agentsOf = (options: typeof mine.agents) =>
          options.map(({ value }) => JSON.parse(value));
        expect(agentsOf(mine.agents)).toEqual([
          "avazal",
          { connectionId: keyA.id, targetId: keyA.targets[0]?.id ?? null },
        ]);
        expect(agentsOf(theirs.agents)).toEqual([
          "avazal",
          { connectionId: keyB.id, targetId: keyB.targets[0]?.id ?? null },
        ]);
      }).pipe(Effect.scoped)
  );
});
