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

  it.effect("edits every field and refuses ids from elsewhere", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      const [team] = yield* provider.teams(token);
      const issue = fake.addIssue({ title: "Dark mode" });
      const done = team?.states.find(({ type }) => type === "completed");
      const bug = team?.labels.find(({ name }) => name === "Bug");
      const updated = yield* provider.update(token, issue.id, {
        title: "Dark mode everywhere",
        description: "All settings pages",
        stateId: done?.id ?? "",
        assigneeId: FAKE_LINEAR_USERS.bob.id,
        priority: 2,
        dueDate: "2026-12-24",
        labelIds: [bug?.id ?? ""],
      });
      expect(updated).toMatchObject({
        identifier: issue.identifier,
        title: "Dark mode everywhere",
        description: "All settings pages",
        state: { type: "completed" },
        assignee: { email: FAKE_LINEAR_USERS.bob.email },
        priority: 2,
        dueDate: "2026-12-24",
        labels: [{ name: "Bug" }],
      });
      const cleared = yield* provider.update(token, updated.id, {
        assigneeId: null,
        dueDate: null,
        labelIds: [],
      });
      expect(cleared).toMatchObject({
        assignee: null,
        dueDate: null,
        labels: [],
      });
      const refused = yield* Effect.flip(
        provider.update(token, updated.id, { stateId: "elsewhere" })
      );
      expect(refused._tag).toBe("LinearInvalid");
    })
  );

  it.effect("creates an issue credited to the member via Avazal", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      const [team] = yield* provider.teams(token);
      const input = { teamId: team?.id ?? "", title: "From chat" };
      const created = yield* provider.create(
        token,
        { ...input, priority: 3 },
        { name: "Dana", avatarUrl: null }
      );
      expect(created).toMatchObject({ title: "From chat", priority: 3 });
      const refused = yield* Effect.flip(
        provider.create(
          token,
          { ...input, teamId: "elsewhere" },
          { name: "Dana", avatarUrl: null }
        )
      );
      expect(refused._tag).toBe("LinearInvalid");
    })
  );

  it.effect("posts comments as the member via Avazal and lists them", () =>
    Effect.gen(function* () {
      const { fake, provider } = yield* setup;
      const token = tokenOf(fake);
      const { id } = fake.addIssue({ title: "Needs a reply" });
      expect(yield* provider.comments(token, id)).toEqual({
        comments: [],
        nextCursor: null,
      });
      const posted = yield* provider.comment(token, id, "On it", {
        name: "Dana",
        avatarUrl: "https://avatars.test/dana.png",
      });
      expect(posted.author).toEqual({
        userId: null,
        name: "Dana",
        avatarUrl: "https://avatars.test/dana.png",
        via: "Avazal",
      });
      const { comments } = yield* provider.comments(token, id);
      expect(comments.map(({ body, author }) => [body, author.name])).toEqual([
        ["On it", "Dana"],
      ]);
      const missing = yield* Effect.flip(
        provider.comment(token, "nope", "Hi", { name: "Dana", avatarUrl: null })
      );
      expect(missing._tag).toBe("LinearInvalid");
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
