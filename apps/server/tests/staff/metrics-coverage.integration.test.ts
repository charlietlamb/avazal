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
        ${start}, ${received}, true from generate_series(1, 5000) i`
      );
      const atCap = yield* read;
      expect(atCap.workspaces[0]).toMatchObject({
        messages: 5000,
        externalEvents: 0,
      });
      expect(atCap.overview.milestones).toBe(0);

      yield* insertEvents(org, sql`values ${slackEvent("overflow")}`);
      const overflow = yield* read;
      expect(overflow.workspaces[0]).toMatchObject({
        messages: null,
        externalEvents: null,
        channels: 2,
        repositories: 1,
      });
      expect(overflow.overview).toEqual({
        workspaces: 1,
        users: 1,
        milestones: 0,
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
      expect((yield* read).workspaces[0]).toMatchObject({
        providers: 2,
        active: 2,
        channels: 2,
        repositories: 498,
        messages: 0,
        externalEvents: 0,
      });

      yield* addRepositories(499, 499);
      const overflow = yield* read;
      expect(overflow.workspaces[0]).toMatchObject({
        providers: 2,
        active: 2,
        channels: null,
        repositories: null,
        messages: null,
        externalEvents: null,
      });
      expect(overflow.overview.milestones).toBeNull();
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff metrics deduplicate shared members and mark the overview milestone cap unavailable",
  () =>
    Effect.gen(function* () {
      const { userId } = yield* seedOrganization("staff-overview");
      const addWorkspaces = (first: number, last: number) =>
        execute(sql`
        with seeded as (
          insert into public.organization (id, name, slug, created_at)
          select 'staff-extra-' || i, 'fixture', 'staff-extra-' || i, now()
          from generate_series(${first}::int, ${last}::int) i returning id
        )
        insert into public.member (id, organization_id, user_id, role, created_at)
        select 'owner:' || id, id, ${userId}, 'owner', now() from seeded`);
      yield* addWorkspaces(1, 11);
      expect((yield* read).overview).toEqual({
        workspaces: 12,
        users: 1,
        milestones: 0,
      });

      yield* addWorkspaces(12, 12);
      expect((yield* read).overview).toEqual({
        workspaces: 13,
        users: 1,
        milestones: null,
      });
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
      const metrics = yield* read;
      expect(metrics.workspaces[0]).toMatchObject({
        channels: null,
        repositories: 1,
        messages: null,
        externalEvents: null,
      });
      expect(metrics.overview.milestones).toBeNull();
    }).pipe(Effect.provide(StaffDatabase))
);
