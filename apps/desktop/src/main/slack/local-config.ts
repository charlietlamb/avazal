type Entry = Readonly<Record<string, unknown>>;

const isEntry = (value: unknown): value is Entry =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const tokenOf = (entry: Entry) =>
  typeof entry.token === "string" && entry.token !== "" ? entry.token : null;

const mentions = (entry: Entry, teamId: string) =>
  Object.values(entry).some(
    (value) =>
      (Array.isArray(value) && value.includes(teamId)) ||
      (isEntry(value) && Object.hasOwn(value, teamId))
  );

export const slackTeams = (raw: unknown): ReadonlyMap<string, Entry> => {
  if (typeof raw !== "string") {
    return new Map();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const teams = isEntry(parsed) ? parsed.teams : undefined;
    return new Map(
      Object.entries(isEntry(teams) ? teams : {}).filter(
        (pair): pair is [string, Entry] =>
          isEntry(pair[1]) && tokenOf(pair[1]) !== null
      )
    );
  } catch {
    return new Map();
  }
};

export const slackTokenFor = (
  teams: ReadonlyMap<string, Entry>,
  teamId: string
) => {
  const exact = teams.get(teamId);
  if (exact !== undefined) {
    return tokenOf(exact);
  }
  const entries = [...teams.values()];
  const match =
    entries.find((entry) => entry.id === teamId) ??
    entries.find((entry) => entry.enterprise_id === teamId) ??
    entries.find((entry) => mentions(entry, teamId));
  return match === undefined ? null : tokenOf(match);
};
