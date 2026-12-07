import { Cache, Context, Data, Duration, Effect, Layer, Option } from "effect";
import {
  type FoundContact,
  slackTeammate,
} from "../../../identity/match/contacts/team-account";
import type { SlackPerson } from "../events/stored-slack";
import type { People } from "../mapping/message-people";
import { SlackConnections } from "../store/slack-connections";
import { SlackApi } from "./slack-api";
import { usersInfo } from "./slack-methods";

export class SlackPeople extends Context.Tag("@avazal/ledger/SlackPeople")<
  SlackPeople,
  {
    readonly named: (
      orgId: string,
      sourceId: string,
      users: readonly string[]
    ) => Effect.Effect<People>;
    readonly contact: (
      orgId: string,
      sourceId: string,
      team: string,
      user: string
    ) => Effect.Effect<Option.Option<FoundContact>>;
  }
>() {}

class PersonKey extends Data.Class<{
  readonly orgId: string;
  readonly sourceId: string;
  readonly user: string;
}> {}

const MAX_USERS = 50;

export const SlackPeopleLive = Layer.effect(
  SlackPeople,
  Effect.gen(function* () {
    const connections = yield* SlackConnections;
    const api = yield* SlackApi;

    const lookup = (key: PersonKey) =>
      Effect.gen(function* () {
        const holder = yield* connections.holder(key.orgId, key.sourceId, {});
        if (Option.isNone(holder)) {
          return Option.none<SlackPerson>();
        }
        const found = yield* usersInfo(
          key.sourceId,
          holder.value.token,
          key.user
        );
        return found.name === undefined
          ? Option.none<SlackPerson>()
          : Option.some<SlackPerson>({
              name: found.name,
              ...(found.image === undefined ? {} : { image: found.image }),
              ...(found.bot ? { bot: true } : {}),
            });
      }).pipe(
        Effect.provideService(SlackApi, api),
        Effect.catchAll(() => Effect.succeed(Option.none<SlackPerson>()))
      );

    const cache = yield* Cache.make({
      capacity: 10_000,
      timeToLive: Duration.hours(6),
      lookup,
    });

    const contact = (
      orgId: string,
      sourceId: string,
      team: string,
      user: string
    ) =>
      Effect.gen(function* () {
        const holder = yield* connections.holder(orgId, sourceId, {});
        if (Option.isNone(holder)) {
          return Option.none<FoundContact>();
        }
        const found = yield* usersInfo(sourceId, holder.value.token, user);
        return Option.some<FoundContact>({
          emails: found.email ? [found.email] : [],
          names: [found.name, found.realName].filter(
            (name): name is string => name !== undefined
          ),
          team: slackTeammate(team, found),
        });
      }).pipe(
        Effect.provideService(SlackApi, api),
        Effect.orElseSucceed(() => Option.none<FoundContact>()),
        Effect.withSpan("SlackPeople.contact")
      );

    return SlackPeople.of({
      contact,
      named: (orgId, sourceId, users) =>
        Effect.forEach(
          [...new Set(users)].slice(0, MAX_USERS),
          (user) =>
            cache
              .get(new PersonKey({ orgId, sourceId, user }))
              .pipe(Effect.map((person) => [user, person] as const)),
          { concurrency: 5 }
        ).pipe(
          Effect.map((found) =>
            Object.fromEntries(
              found.flatMap(([user, person]) =>
                Option.match(person, {
                  onNone: () => [],
                  onSome: (value) => [[user, value] as const],
                })
              )
            )
          ),
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("SlackPeople.named")
        ),
    });
  })
);
