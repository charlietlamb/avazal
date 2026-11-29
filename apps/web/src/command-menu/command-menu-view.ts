import { labelRank, MatchTier, matchesWords } from "@avazal/schema/match";
import {
  appNamedBy,
  commandMenuAppLabel,
} from "@/command-menu/command-menu-apps";
import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuGroup,
  CommandMenuItem,
  CommandMenuSection,
  CommandMenuView,
} from "@/command-menu/command-menu-types";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";

export const RECENT_HEADING = "Recent";

const HEADING_ORDER: readonly string[] = [RECENT_HEADING, "Go to", "Actions"];

const COMMANDS_HEADING = "Actions";

const MAX_MATCHES = 30;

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

const filterToApp = (
  groups: readonly CommandMenuGroup[],
  app: CommandMenuApp
): readonly CommandMenuGroup[] =>
  app === "all"
    ? groups
    : groups.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.app === app),
      }));

const firstByKey = () => {
  const seen = new Set<string>();
  return (item: CommandMenuItem) => {
    const first = !seen.has(item.key);
    seen.add(item.key);
    return first;
  };
};

const withoutRepeats = (
  sections: readonly CommandMenuSection[]
): CommandMenuSection[] => {
  const first = firstByKey();
  return sections
    .map((section) => ({ ...section, items: section.items.filter(first) }))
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

const matchOrder = (item: CommandMenuItem, query: string) => {
  const rank = labelRank(item.label, query);
  return item.demoted && rank !== MatchTier.exact
    ? rank
    : rank + MatchTier.exact;
};

const haystacks = new WeakMap<CommandMenuItem, string>();

const haystackOf = (item: CommandMenuItem) => {
  const known = haystacks.get(item);
  if (known !== undefined) {
    return known;
  }
  const haystack = item.keywords.join(" ").toLowerCase();
  haystacks.set(item, haystack);
  return haystack;
};

const rankedMatches = (
  groups: readonly CommandMenuGroup[],
  query: string
): Ranked[] => {
  const first = firstByKey();
  return groups
    .filter((group) => (group.shown ?? "always") !== "browsing")
    .flatMap((group) => group.items.map((item) => ({ group, item })))
    .filter(({ item }) => matchesWords(query, haystackOf(item)))
    .filter(({ item }) => first(item))
    .map((match) => ({ ...match, rank: matchOrder(match.item, query) }))
    .toSorted((a, b) => b.rank - a.rank)
    .slice(0, MAX_MATCHES);
};

const appSection = (
  groups: readonly CommandMenuGroup[],
  app: RailSpace
): CommandMenuSection => {
  const first = firstByKey();
  return {
    heading: commandMenuAppLabel(app),
    items: groups
      .filter((group) => group.kind !== "places")
      .filter((group) => (group.shown ?? "always") !== "browsing")
      .toSorted((a, b) => headingRank(a.heading) - headingRank(b.heading))
      .flatMap((group) => group.items)
      .filter((item) => item.app === app)
      .filter(first),
  };
};

const withAppFirst = (
  groups: readonly CommandMenuGroup[],
  query: string,
  sections: CommandMenuSection[]
): CommandMenuSection[] => {
  const app = appNamedBy(query);
  const lead = app === null ? null : appSection(groups, app);
  if (lead === null || lead.items.length === 0) {
    return sections;
  }
  const led = new Set(lead.items.map((item) => item.key));
  return [
    lead,
    ...sections
      .map((section) => ({
        heading: section.heading ?? "Results",
        items: section.items.filter((item) => !led.has(item.key)),
      }))
      .filter((section) => section.items.length > 0),
  ];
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
  const shown = filterToApp(groups, app);
  if (text === "") {
    return { sections: browse(shown, app), searchText: null };
  }
  return {
    sections: withAppFirst(shown, text, searchSections(shown, text)),
    searchText:
      search === null || (app !== "all" && searchApp !== app) ? null : text,
  };
};
