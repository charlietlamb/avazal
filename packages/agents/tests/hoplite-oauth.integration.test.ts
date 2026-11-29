import { afterAll, expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentConnection, agentOAuthState } from "@avazal/db/schema";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import { Connections } from "../src/repositories/connections";
import { AgentsTestLive, tenancy } from "./support/agents-test-live";
import { fakeHoplite } from "./support/fake-hoplite";

const fake = fakeHoplite();
process.env.HOPLITE_API_URL = fake.url;
process.env.HOPLITE_OAUTH_RESOURCE = `${fake.url}/mcp`;
afterAll(() => fake.stop());

const REDIRECT = "https://avazal.test/v1/agents/connections/oauth/callback";
const REFRESH_SOON = 30;
const HOUR = 3600;

const consent = (member: Member) =>
  Effect.gen(function* () {
    const connections = yield* Connections;
    const { url } = yield* connections.authorize(
      member,
      { provider: "hoplite", shared: false },
      REDIRECT
    );
    const answer = yield* Effect.promise(() =>
      fetch(url, { redirect: "manual" })
    );
    const back = new URL(answer.headers.get("location") ?? "");
    return {
      state: back.searchParams.get("state") ?? "",
      code: Redacted.make(back.searchParams.get("code") ?? ""),
    };
  });

const connectHoplite = (member: Member) =>
  Effect.gen(function* () {
    const connections = yield* Connections;
    const callback = yield* consent(member);
    return yield* connections.connect(member, {
      _tag: "OAuthCallback",
      ...callback,
    });
  });

const storedSecret = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(agentConnection).where(eq(agentConnection.id, id))
    )
  ).pipe(Effect.map(([row]) => row));

it.live(AgentsTestLive)("hoplite oauth", (it) => {
  it.effect("connects with PKCE through a registered client", () =>
    Effect.gen(function* () {
      fake.expiresIn(HOUR);
      const { alice } = yield* tenancy("oauth-connect");
      const db = yield* Database;
      const registered = fake.counts.registered;
      const connected = yield* connectHoplite(alice);
      expect(connected.harness).toBe("hoplite");
      expect(connected.access).toMatchObject({
        _tag: "OAuth",
        scopes: ["offline_access", "thread:create"],
      });
      expect(connected.principal).toBe("Hoplite account");
      expect(connected.targets).toEqual([{ id: "p1", label: "acme/demo" }]);
      expect(fake.counts.registered).toBe(registered + 1);
      const row = yield* storedSecret(connected.id);
      const raw = Buffer.from(row?.secret as Uint8Array).toString("latin1");
      expect(raw).not.toContain("oat_");
      expect(raw).not.toContain("ort_");
      const pending = yield* Effect.promise(() =>
        db
          .select()
          .from(agentOAuthState)
          .where(eq(agentOAuthState.organizationId, alice.organizationId))
      );
      expect(pending).toEqual([]);
    })
  );

  it.effect("refuses a state that was used, expired or someone else's", () =>
    Effect.gen(function* () {
      fake.expiresIn(HOUR);
      const { alice, bob } = yield* tenancy("oauth-state");
      const connections = yield* Connections;
      const callback = yield* consent(alice);
      const stolen = yield* Effect.flip(
        connections.connect(bob, { _tag: "OAuthCallback", ...callback })
      );
      expect(stolen._tag).toBe("AgentRejected");
      yield* connections.connect(alice, { _tag: "OAuthCallback", ...callback });
      const reused = yield* Effect.flip(
        connections.connect(alice, { _tag: "OAuthCallback", ...callback })
      );
      expect(reused.message).toContain("expired");
    })
  );

  it.effect("refreshes before expiry and stores the rotated token", () =>
    Effect.gen(function* () {
      fake.expiresIn(REFRESH_SOON);
      const { alice } = yield* tenancy("oauth-refresh");
      const connections = yield* Connections;
      const connected = yield* connectHoplite(alice);
      const before = yield* storedSecret(connected.id);
      fake.expiresIn(HOUR);
      const refreshed = fake.counts.refreshed;
      const { client } = yield* connections.resolve(alice, connected.id);
      yield* client.probe;
      yield* client.probe;
      expect(fake.counts.refreshed).toBe(refreshed + 1);
      const after = yield* storedSecret(connected.id);
      expect(after?.secret).not.toEqual(before?.secret);
      expect(after?.expiresAt?.getTime()).toBeGreaterThan(
        before?.expiresAt?.getTime() ?? 0
      );
      const reopened = yield* connections.resolve(alice, connected.id);
      yield* reopened.client.probe;
      expect(after?.status).toBe("ok");
    })
  );

  it.effect("shares one refresh between concurrent runs", () =>
    Effect.gen(function* () {
      fake.expiresIn(REFRESH_SOON);
      const { alice } = yield* tenancy("oauth-shared");
      const connections = yield* Connections;
      const connected = yield* connectHoplite(alice);
      fake.expiresIn(HOUR);
      const refreshed = fake.counts.refreshed;
      const runs = yield* Effect.all(
        [1, 2, 3].map(() => connections.resolve(alice, connected.id))
      );
      yield* Effect.all(
        runs.map(({ client }) => client.probe),
        { concurrency: "unbounded" }
      );
      expect(fake.counts.refreshed).toBe(refreshed + 1);
    })
  );

  it.effect("marks the connection broken when the grant is revoked", () =>
    Effect.gen(function* () {
      fake.expiresIn(REFRESH_SOON);
      const { alice } = yield* tenancy("oauth-revoked");
      const connections = yield* Connections;
      const connected = yield* connectHoplite(alice);
      fake.revokeAll();
      const { client } = yield* connections.resolve(alice, connected.id);
      const error = yield* Effect.flip(client.probe);
      expect(error.reason).toBe("unauthorized");
      expect(error.message).toContain("Reconnect");
      const [listed] = yield* connections.list(alice);
      expect(listed?.status).toBe("broken");
    })
  );
});
