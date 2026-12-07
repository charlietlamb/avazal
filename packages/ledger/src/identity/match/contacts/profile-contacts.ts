import { githubAppConfig } from "@avazal/config/github-app";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { SlackPeople } from "../../../sources/slack/api/slack-people";
import type { LedgerDb } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";
import type { Contact } from "../store/sealed-contact";
import { githubContacts } from "./github-contacts";

export class ProfileContacts extends Context.Tag(
  "@avazal/ledger/ProfileContacts"
)<
  ProfileContacts,
  {
    readonly read: (
      orgId: string,
      actors: readonly string[]
    ) => Effect.Effect<ReadonlyMap<string, Contact>>;
  }
>() {}

const SLACK_USER = /^slack:user:([^:]+):([^:]+)$/;
const GITHUB_USER = /^github:user:(.+)$/;

const TeamSource = Schema.Struct({ teamId: Schema.String, sourceId: Schema.String });

const teamSources = (db: LedgerDb, orgId: string) =>
  select(
    db,
    TeamSource,
    sql`select team_id as "teamId", source_id as "sourceId" from ledger.slack_installs
      where org_id = ${orgId} and disabled_at is null`
  ).pipe(
    Effect.map((rows) => new Map(rows.map((row) => [row.teamId, row.sourceId]))),
    Effect.orElseSucceed(() => new Map<string, string>())
  );

const slackContacts = (
  people: typeof SlackPeople.Service,
  db: LedgerDb,
  orgId: string,
  actors: readonly string[]
) =>
  Effect.gen(function* () {
    const sources = yield* teamSources(db, orgId);
    return yield* Effect.forEach(
      actors.flatMap((actor) => {
        const [, team = "", user = ""] = SLACK_USER.exec(actor) ?? [];
        const sourceId = sources.get(team);
        return sourceId ? [{ actor, sourceId, user }] : [];
      }),
      ({ actor, sourceId, user }) =>
        Effect.map(
          people.contact(orgId, sourceId, user),
          (contact) => [actor, contact] as const
        ),
      { concurrency: 4 }
    );
  });

export const ProfileContactsLive = Layer.effect(
  ProfileContacts,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const slack = yield* Effect.serviceOption(SlackPeople);
    const github = yield* githubAppConfig;
    return ProfileContacts.of({
      read: (orgId, actors) =>
        Effect.all([
          Option.match(slack, {
            onNone: () => Effect.succeed([]),
            onSome: (people) => slackContacts(people, db, orgId, actors),
          }),
          Option.match(github, {
            onNone: () => Effect.succeed(new Map<string, Contact>()),
            onSome: (app) =>
              Effect.map(
                githubContacts(
                  app,
                  db,
                  orgId,
                  actors.flatMap((actor) => GITHUB_USER.exec(actor)?.[1] ?? [])
                ),
                (found) =>
                  new Map([...found].map(([login, contact]) => [`github:user:${login}`, contact]))
              ),
          }),
        ]).pipe(
          Effect.map(([fromSlack, fromGithub]) => new Map([...fromSlack, ...fromGithub])),
          Effect.withSpan("ProfileContacts.read")
        ),
    });
  })
);
