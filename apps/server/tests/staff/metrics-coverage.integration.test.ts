import { expect } from "bun:test";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import {
  execute,
  insertEvents,
  message,
  read,
  received,
  StaffDatabase,
  setup,
  slackEvent,
  start,
} from "./metrics-fixtures";

it.effect(
  "staff metrics return complete counts at the event cap and unavailable above it",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* insertEvents(
        org,
        sql`
      select 'batch-' || i, 'batch-' || i, 'slack', 'Copen', ${message},
        ${start}, ${received}, true, null::text from generate_series(1, 5000) i`
      );
      expect((yield* read).organizations[0]).toMatchObject({
        messages: 5000,
        milestones: 0,
      });

      yield* insertEvents(org, sql`values ${slackEvent("overflow")}`);
      expect((yield* read).organizations[0]).toMatchObject({
        messages: null,
        milestones: null,
        channels: 2,
        repositories: 1,
      });
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff metrics return no partial counts when recording targets overflow",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* execute(sql`
      update ledger.source_targets set state = 'stopped'
      where org_id = ${org} and source_id = 'slack' and target not in ('Copen', 'Cerased')`);
      const addRepositories = (first: number, last: number) =>
        execute(sql`
        insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
        select ${org}, 'github', i::text, 'recording', 'fixture', now() from generate_series(${first}::int, ${last}::int) i`);
      yield* addRepositories(2, 498);
      expect((yield* read).organizations[0]).toMatchObject({
        sources: ["github_app", "slack"],
        channels: 2,
        repositories: 498,
        messages: 0,
        milestones: 0,
      });

      yield* addRepositories(499, 499);
      expect((yield* read).organizations[0]).toMatchObject({
        sources: ["github_app", "slack"],
        channels: null,
        repositories: null,
        messages: null,
        milestones: null,
        days: null,
        places: null,
        lastActiveAt: null,
      });
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff metrics name every organization and list the most active first",
  () =>
    Effect.gen(function* () {
      yield* seedOrganization("staff-quiet");
      const org = yield* setup;
      yield* insertEvents(org, sql`values ${slackEvent("busy")}`);
      const { organizations } = yield* read;
      expect(
        organizations.map(({ id, messages }) => ({ id, messages }))
      ).toEqual([
        { id: org, messages: 1 },
        { id: expect.not.stringMatching(org), messages: 0 },
      ]);
      expect(organizations.every(({ name }) => name.length > 0)).toBe(true);
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff metrics report unknown Slack recording coverage without masking repository counts",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* execute(sql`
        delete from ledger.source_targets
        where org_id = ${org} and source_id = 'slack' and target <> 'Copen'`);
      yield* execute(sql`
        delete from ledger.slack_channels
        where org_id = ${org} and source_id = 'slack' and channel_id = 'Copen'`);
      expect((yield* read).organizations[0]).toMatchObject({
        channels: null,
        repositories: 1,
        messages: null,
        milestones: null,
      });
    }).pipe(Effect.provide(StaffDatabase))
);
