import { expect } from "bun:test";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import {
  deployment,
  end,
  eraseAt,
  event,
  execute,
  insertEvents,
  message,
  pull,
  read,
  StaffDatabase,
  setup,
  slackEvent,
  start,
} from "./metrics-fixtures";

const workspaceId = /^[a-f0-9]{16}$/;
it.effect("staff metrics distinguish available zero from unavailable", () =>
  Effect.gen(function* () {
    const empty = yield* read;
    expect(empty.overview).toEqual({ workspaces: 0, users: 0, milestones: 0 });
    expect(empty.workspaces).toEqual([]);

    yield* seedOrganization("staff-metrics");
    expect((yield* read).workspaces).toEqual([
      {
        id: expect.stringMatching(workspaceId),
        members: 1,
        providers: 0,
        active: 0,
        channels: 0,
        repositories: 0,
        messages: 0,
        externalEvents: 0,
        inboxCreated: 0,
        inboxMarkedDone: 0,
        notifications: 0,
      },
    ]);
  }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff metrics count only shared current unerased allowlisted events in complete UTC days",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* execute(sql`
      insert into ledger.erasures (org_id, source_id, scope, key, generation, erased_at) values
        (${org}, 'slack', 'message', 'deleted', 1, ${eraseAt}),
        (${org}, 'slack', 'channel', 'Cerased', 1, ${eraseAt}),
        (${org}, 'github', 'source', 'github', 1, ${eraseAt})`);
      yield* insertEvents(
        org,
        sql`values ${sql.join(
          [
            slackEvent("start", { receivedAt: end }),
            slackEvent("last", {
              at: "2025-02-11T23:59:59.999999Z",
            }),
            slackEvent("early", {
              at: "2025-02-04T23:59:59.999999Z",
            }),
            slackEvent("end", { at: end }),
            slackEvent("old-version", {
              logical: "versioned",
              current: false,
            }),
            slackEvent("current-version", { logical: "versioned" }),
            slackEvent("deleted"),
            event("deleted-deploy", "slack", "Copen", deployment, {
              logical: "deleted:deploy",
            }),
            slackEvent("old-channel", {
              target: "Cerased",
              receivedAt: eraseAt,
            }),
            slackEvent("new-channel", { target: "Cerased" }),
            event("old-source", "github", "1", pull, { receivedAt: eraseAt }),
            event("new-source", "github", "1", pull),
            event("slack-milestone", "slack", "Copen", deployment),
            event("wrong-provider", "slack", "Copen", pull),
            event(
              "github-comment",
              "github",
              "1",
              "github.issue_comment.created"
            ),
            event("slack-edit", "slack", "Copen", "slack.message.edited"),
            event("linear-issue", "linear", "team", "linear.issue.created"),
            event("private-source", "private", "Copen", message),
            event("disabled-source", "disabled", "Copen", message),
            event("inactive-slack", "slack-off", "Copen", message),
            event("inactive-github", "github-off", "2", pull),
            ...[
              "Cscoped",
              "Cprivate",
              "Ddm",
              "Cpaused",
              "Cunknown",
              "Cstopped",
            ].map((target) => slackEvent(target, { target })),
          ],
          sql`, `
        )}`
      );

      const metrics = yield* read;
      expect(metrics.window).toEqual({
        start: new Date(start),
        end: new Date(end),
      });
      expect(metrics.overview).toEqual({
        workspaces: 1,
        users: 1,
        milestones: 2,
      });
      expect(metrics.workspaces).toEqual([
        {
          id: expect.stringMatching(workspaceId),
          members: 1,
          providers: 2,
          active: 2,
          channels: 2,
          repositories: 1,
          messages: 4,
          externalEvents: 2,
          inboxCreated: 0,
          inboxMarkedDone: 0,
          notifications: 0,
        },
      ]);
    }).pipe(Effect.provide(StaffDatabase))
);
