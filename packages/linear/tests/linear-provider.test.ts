import { expect } from "bun:test";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { FAKE_LINEAR_USERS } from "@avazal/fakes/linear/linear-fake-state";
import type { LinearIssueKey } from "@avazal/schema/linear/linear";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Redacted } from "effect";
import { LinearProvider } from "../src/linear-provider";
import { LinearTestLayer } from "./linear-test-layer";

const setup = Effect.all({ fake: LinearFake, provider: LinearProvider });
const tokenOf = (fake: typeof LinearFake.Service) =>
  Redacted.make(fake.grantToken());
const identifiers = (page: { issues: readonly { identifier: string }[] }) =>
  page.issues.map(({ identifier }) => identifier);

it.layer(LinearTestLayer)("Linear provider against the fake", (it) => {
  it.effect("connects as the app and rotates refresh tokens", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const authorize = new URL(
        Option.getOrThrow(provider.authorizeUrl("state-1", "http://cb"))
      );
      expect(Object.fromEntries(authorize.searchParams)).toMatchObject({
        actor: "app",
        state: "state-1",
        scope: "read,write,issues:create,comments:create",
      });
      const tokens = yield* provider.exchange(fake.grantCode(), "http://cb");
      expect(yield* provider.workspace(tokens.accessToken)).toEqual(
        fake.workspace
      );
      const renewed = yield* provider.refresh(tokens.refreshToken);
      expect(Redacted.value(renewed.accessToken)).not.toBe(
        Redacted.value(tokens.accessToken)
      );
      const reused = yield* Effect.flip(provider.refresh(tokens.refreshToken));
      expect(reused._tag).toBe("LinearUnauthorized");
      const spent = yield* Effect.flip(
        provider.exchange("unknown", "http://cb")
      );
      expect(spent._tag).toBe("LinearUnauthorized");
    })
  );

  it.effect("reads teams with states and labels, and views", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      const [team] = yield* provider.teams(token);
      expect(team?.key).toBe("ENG");
      expect(team?.states.map(({ type }) => type)).toEqual([
        "backlog",
        "unstarted",
        "started",
        "completed",
        "canceled",
      ]);
      expect(team?.labels.map(({ name }) => name)).toEqual(["Bug", "Feature"]);
      expect(yield* provider.views(token)).toEqual([
        { id: expect.any(String), name: "Bugs", teamId: team?.id ?? "" },
      ]);
    })
  );

  it.effect("lists issues by team, view, assignee and key", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      const [team] = yield* provider.teams(token);
      const [view] = yield* provider.views(token);
      const byTeam = yield* provider.issues(token, {
        _tag: "Team",
        teamId: team?.id ?? "",
      });
      expect(identifiers(byTeam)).toEqual(["ENG-3", "ENG-2", "ENG-1"]);
      const bug = byTeam.issues[1];
      expect(bug).toMatchObject({
        title: "Export hangs on large CSVs",
        priority: 1,
        dueDate: "2026-12-01",
        state: { name: "In Progress", type: "started" },
        assignee: { email: FAKE_LINEAR_USERS.alice.email },
        labels: [{ name: "Bug" }],
      });
      expect(bug?.createdAt).toBeInstanceOf(Date);
      const bugs = yield* provider.issues(token, {
        _tag: "View",
        viewId: view?.id ?? "",
      });
      expect(identifiers(bugs)).toEqual(["ENG-2"]);
      const mine = yield* provider.issues(token, {
        _tag: "Assignee",
        email: "ALICE@example.com",
      });
      expect(identifiers(mine)).toEqual(["ENG-2"]);
      const keys: LinearIssueKey[] = [
        "ENG-1" as LinearIssueKey,
        (bug?.id ?? "") as LinearIssueKey,
        "ENG-99" as LinearIssueKey,
      ];
      const found = yield* provider.issues(token, { _tag: "Keys", keys });
      expect(identifiers(found).sort()).toEqual(["ENG-1", "ENG-2"]);
    })
  );

  it.effect("pages fifty issues at a time", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      for (let n = 0; n < 60; n++) {
        fake.addIssue({ title: `Bulk ${n}` });
      }
      const [team] = yield* provider.teams(token);
      const scope = { _tag: "Team", teamId: team?.id ?? "" } as const;
      const first = yield* provider.issues(token, scope);
      expect(first.issues).toHaveLength(50);
      expect(first.nextCursor).not.toBeNull();
      const rest = yield* provider.issues(
        token,
        scope,
        first.nextCursor ?? undefined
      );
      expect(rest.issues.length).toBeGreaterThan(0);
      expect(rest.nextCursor).toBeNull();
    })
  );

  it.effect("reports a revoked or unknown token as unauthorized", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      yield* provider.revoke(token);
      const revoked = yield* Effect.flip(provider.teams(token));
      expect(revoked._tag).toBe("LinearUnauthorized");
      const unknown = yield* Effect.flip(
        provider.teams(Redacted.make("nobody"))
      );
      expect(unknown._tag).toBe("LinearUnauthorized");
    })
  );
});
