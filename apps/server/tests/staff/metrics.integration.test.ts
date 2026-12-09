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

it.effect("staff metrics distinguish available zero from unavailable", () =>
  Effect.gen(function* () {
    expect((yield* read).organizations).toEqual([]);

    const { organizationId, memberId } =
      yield* seedOrganization("staff-metrics");
    const quietDays = Array.from({ length: 7 }, () => ({
      slack: 0,
      github: 0,
    }));
    expect((yield* read).organizations).toEqual([
      {
        id: organizationId,
        name: "staff-metrics",
        logo: null,
        createdAt: new Date(0),
        members: 1,
        sources: [],
        channels: 0,
        repositories: 0,
        messages: 0,
        milestones: 0,
        lastActiveAt: null,
        days: quietDays,
        places: [],
        inboxCreated: 0,
        inboxMarkedDone: 0,
        notifications: 0,
        people: [
          {
            id: memberId,
            name: "staff-metrics",
            email: "staff-metrics@example.com",
            image: null,
            role: "owner",
            joinedAt: expect.any(Date),
            accounts: [],
            events: 0,
            activeDays: 0,
            lastActiveAt: null,
            days: quietDays,
            inboxCreated: 0,
            inboxMarkedDone: 0,
            notifications: 0,
          },
        ],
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
      expect(metrics.start).toEqual(new Date(start));
      expect(metrics.end).toEqual(new Date(end));
      expect(metrics.organizations).toMatchObject([
        {
          id: org,
          members: 1,
          sources: ["github_app", "slack"],
          channels: 2,
          repositories: 1,
          messages: 4,
          milestones: 2,
          lastActiveAt: new Date("2025-02-11T23:59:59.999Z"),
          days: [
            { slack: 4, github: 1 },
            { slack: 0, github: 0 },
            { slack: 0, github: 0 },
            { slack: 0, github: 0 },
            { slack: 0, github: 0 },
            { slack: 0, github: 0 },
            { slack: 1, github: 0 },
          ],
          places: [
            { kind: "slack", name: "Copen", events: 4 },
            { kind: "github_app", name: "1", events: 1 },
            { kind: "slack", name: "Cerased", events: 1 },
          ],
          inboxCreated: 0,
          inboxMarkedDone: 0,
          notifications: 0,
        },
      ]);
    }).pipe(Effect.provide(StaffDatabase))
);
