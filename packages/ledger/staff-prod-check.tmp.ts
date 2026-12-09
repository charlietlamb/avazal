import { organizationsQuery } from "./src/store/staff/metrics-query";
import { StaffOrganization, utcWindow } from "../schema/src/staff/metrics";
import { PgDialect } from "drizzle-orm/pg-core";
import { Schema } from "effect";
import pg from "pg";

const window = utcWindow(new Date());
const query = new PgDialect().sqlToQuery(organizationsQuery(window));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query("begin read only");
await client.query(
  "set local statement_timeout = '5s'; set local timezone = 'UTC'; set local search_path = pg_catalog, pg_temp;"
);
const started = performance.now();
const { rows } = await client.query(query.sql, query.params);
const elapsed = Math.round(performance.now() - started);
await client.query("rollback");
await client.end();

const organizations = Schema.decodeUnknownSync(Schema.Array(StaffOrganization))(rows);
const fields = [
  "members",
  "channels",
  "repositories",
  "messages",
  "milestones",
  "days",
  "places",
  "inboxCreated",
  "inboxMarkedDone",
  "notifications",
  "sources",
] as const;
const sum = (pick: (o: StaffOrganization) => number | null) =>
  organizations.reduce((t, o) => t + (pick(o) ?? 0), 0);
const people = organizations.flatMap((o) => o.people);
console.log(
  JSON.stringify(
    {
      elapsedMs: elapsed,
      window: { start: window.start, end: window.end },
      organizations: organizations.length,
      unavailable: Object.fromEntries(
        fields.map((f) => [f, organizations.filter((o) => o[f] === null).length])
      ),
      totals: {
        members: sum((o) => o.members),
        people: people.length,
        activePeople: people.filter((p) => (p.events ?? 0) > 0).length,
        peopleEventsNull: people.filter((p) => p.events === null).length,
        messages: sum((o) => o.messages),
        milestones: sum((o) => o.milestones),
        personEvents: people.reduce((t, p) => t + (p.events ?? 0), 0),
        inboxCreated: sum((o) => o.inboxCreated),
        inboxMarkedDone: sum((o) => o.inboxMarkedDone),
        notifications: sum((o) => o.notifications),
        personNotifications: people.reduce((t, p) => t + (p.notifications ?? 0), 0),
        personInboxCreated: people.reduce((t, p) => t + (p.inboxCreated ?? 0), 0),
        dayTotal: organizations.reduce(
          (t, o) => t + (o.days ?? []).reduce((d, x) => d + x.slack + x.github, 0),
          0
        ),
        membersMatchPeople: organizations.every((o) => o.members === o.people.length),
      },
    },
    null,
    2
  )
);
