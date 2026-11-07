import { Option, Schema } from "effect";

const TeamEntry = Schema.Struct(
  { token: Schema.NonEmptyString },
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);
type TeamEntry = typeof TeamEntry.Type;

const LocalConfig = Schema.parseJson(
  Schema.Struct({
    teams: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  })
);

const decodeConfig = Schema.decodeUnknownOption(LocalConfig);
const decodeEntry = Schema.decodeUnknownOption(TeamEntry);

const mentions = (entry: TeamEntry, teamId: string) =>
  Object.values(entry).some(
    (value) =>
      (Array.isArray(value) && value.includes(teamId)) ||
      (typeof value === "object" &&
        value !== null &&
        Object.hasOwn(value, teamId))
  );

export const slackTeams = (raw: unknown): ReadonlyMap<string, TeamEntry> =>
  new Map(
    Option.match(decodeConfig(raw), {
      onNone: () => [],
      onSome: ({ teams }) =>
        Object.entries(teams).flatMap(([teamId, value]) =>
          Option.match(decodeEntry(value), {
            onNone: () => [],
            onSome: (entry) => [[teamId, entry] as const],
          })
        ),
    })
  );

export const slackTokenFor = (
  teams: ReadonlyMap<string, TeamEntry>,
  teamId: string
) => {
  const exact = teams.get(teamId);
  if (exact !== undefined) {
    return exact.token;
  }
  const entries = [...teams.values()];
  const match =
    entries.find((entry) => entry.id === teamId) ??
    entries.find((entry) => entry.enterprise_id === teamId) ??
    entries.find((entry) => mentions(entry, teamId));
  return match === undefined ? null : match.token;
};
