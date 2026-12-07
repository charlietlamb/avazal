import { githubAppConfig } from "@avazal/config/github-app";
import { Context, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { SlackPeople } from "../../../sources/slack/api/slack-people";
import type { LedgerDb } from "../../../store/ledger-db";
import { slackTeamSources } from "../store/contact-sources";
import { githubContacts } from "./github-contacts";
import type { FoundContact } from "./team-account";

export class ProfileContacts extends Context.Tag(
  "@avazal/ledger/ProfileContacts"
)<
  ProfileContacts,
  {
    readonly read: (
      orgId: string,
      actors: readonly string[]
    ) => Effect.Effect<ReadonlyMap<string, Option.Option<FoundContact>>>;
  }
>() {}

const SLACK_USER = /^slack:user:([^:]+):([^:]+)$/;
const GITHUB_USER = /^github:user:(.+)$/;

const slackContacts = (
  people: typeof SlackPeople.Service,
  db: LedgerDb,
  orgId: string,
  actors: readonly string[]
) =>
  Effect.gen(function* () {
    const sources = yield* slackTeamSources(db, orgId);
    return yield* Effect.forEach(
      actors.flatMap((actor) => {
        const [, team = "", user = ""] = SLACK_USER.exec(actor) ?? [];
        const sourceId = sources.get(team);
        return sourceId ? [{ actor, sourceId, team, user }] : [];
      }),
      ({ actor, sourceId, team, user }) =>
        Effect.map(
          people.contact(orgId, sourceId, team, user),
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
            onNone: () =>
              Effect.succeed(new Map<string, Option.Option<FoundContact>>()),
            onSome: (app) =>
              Effect.map(
                githubContacts(
                  app,
                  db,
                  orgId,
                  actors.flatMap((actor) => GITHUB_USER.exec(actor)?.[1] ?? [])
                ),
                (found) =>
                  new Map(
                    [...found].map(([login, contact]) => [
                      `github:user:${login}`,
                      contact,
                    ])
                  )
              ),
          }),
        ]).pipe(
          Effect.map(
            ([fromSlack, fromGithub]) => new Map([...fromSlack, ...fromGithub])
          ),
          Effect.withSpan("ProfileContacts.read")
        ),
    });
  })
);
