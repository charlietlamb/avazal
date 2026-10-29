import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuGroup,
  CommandMenuItem,
  CommandMenuSection,
  CommandMenuView,
} from "@/command-menu/command-menu-types";
import { labelRank, menuScore } from "@/command-menu/menu-score";

export const RECENT_HEADING = "Recent";

const HEADING_ORDER: readonly string[] = [RECENT_HEADING, "Go to", "Actions"];

const COMMANDS_HEADING = "Actions";

const headingRank = (heading: string) => {
  const index = HEADING_ORDER.indexOf(heading);
  return index === -1 ? HEADING_ORDER.length : index;
};

const placeItems = (groups: readonly CommandMenuGroup[]) =>
  new Map(
    groups
      .filter((group) => group.kind === "places")
      .flatMap((group) => group.items.map((item) => [item.key, item] as const))
  );

const withLiveItems = (
  group: CommandMenuGroup,
  live: ReadonlyMap<string, CommandMenuItem>
): CommandMenuGroup =>
  group.heading === RECENT_HEADING
    ? { ...group, items: group.items.map((item) => live.get(item.key) ?? item) }
    : group;

const inApp = (
  groups: readonly CommandMenuGroup[],
  app: CommandMenuApp
): readonly CommandMenuGroup[] =>
  app === "all"
    ? groups
    : groups.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.app === app),
      }));

const withoutRepeats = (
  sections: readonly CommandMenuSection[]
): CommandMenuSection[] => {
  const seen = new Set<string>();
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (seen.has(item.key)) {
          return false;
        }
        seen.add(item.key);
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);
};

const browse = (
  groups: readonly CommandMenuGroup[],
  app: CommandMenuApp
): CommandMenuSection[] => {
  const live = placeItems(
    groups.filter((group) => group.heading !== RECENT_HEADING)
  );
  const hidden = app === "all" ? "searching" : null;
  return withoutRepeats(
    groups
      .filter((group) => (group.shown ?? "always") !== hidden)
      .filter((group) => group.items.length > 0)
      .map((group) => withLiveItems(group, live))
      .toSorted((a, b) => headingRank(a.heading) - headingRank(b.heading))
      .map((group) => ({ heading: group.heading, items: group.items }))
  );
};

interface Ranked {
  readonly group: CommandMenuGroup;
  readonly item: CommandMenuItem;
  readonly rank: number;
}

const rankedMatches = (
  groups: readonly CommandMenuGroup[],
  query: string
): Ranked[] => {
  const seen = new Set<string>();
  return groups
    .filter((group) => (group.shown ?? "always") !== "browsing")
    .flatMap((group) => group.items.map((item) => ({ group, item })))
    .filter(({ item }) => menuScore(item.keywords.join(" "), query) > 0)
    .filter(({ item }) => {
      if (seen.has(item.key)) {
        return false;
      }
      seen.add(item.key);
      return true;
    })
    .map((match) => ({ ...match, rank: labelRank(match.item.label, query) }))
    .toSorted((a, b) => b.rank - a.rank);
};

const searchSections = (
  groups: readonly CommandMenuGroup[],
  query: string
): CommandMenuSection[] => {
  const matches = rankedMatches(groups, query);
  const places = matches.filter((match) => match.group.kind === "places");
  const commands = matches.filter((match) => match.group.kind !== "places");
  const firstPlace = places[0];
  if (firstPlace === undefined || commands.length === 0) {
    return matches.length === 0
      ? []
      : [{ heading: null, items: matches.map((match) => match.item) }];
  }
  return [
    {
      heading: firstPlace.group.heading,
      items: places.map((match) => match.item),
    },
    { heading: COMMANDS_HEADING, items: commands.map((match) => match.item) },
  ];
};

export const commandMenuView = (
  { groups, search, searchApp }: CommandMenuContents,
  query: string,
  app: CommandMenuApp = "all"
): CommandMenuView => {
  const text = query.trim();
  const shown = inApp(groups, app);
  if (text === "") {
    return { sections: browse(shown, app), searchText: null };
  }
  return {
    sections: searchSections(shown, text),
    searchText:
      search === null || (app !== "all" && searchApp !== app) ? null : text,
  };
};
