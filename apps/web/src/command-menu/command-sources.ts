import { useId, useLayoutEffect, useSyncExternalStore } from "react";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import type {
  CommandMenuContents,
  CommandMenuGroup,
  CommandSearch,
  CommandSource,
  CommandSourceScope,
} from "@/command-menu/command-menu-types";
import type { RailSpace } from "@/components/shell/rail-spaces";

const SCOPE_ORDER: readonly CommandSourceScope[] = ["space", "global"];

export const mergeSources = (
  sources: readonly CommandSource[]
): CommandMenuContents => {
  const ordered = SCOPE_ORDER.flatMap((scope) =>
    sources.filter((source) => source.scope === scope)
  );
  const byHeading = new Map<string, CommandMenuGroup>();
  for (const group of ordered.flatMap((source) => source.groups)) {
    const merged = byHeading.get(group.heading);
    byHeading.set(group.heading, {
      ...merged,
      ...group,
      items: [...(merged?.items ?? []), ...group.items],
    });
  }
  const searching = ordered.find((source) => source.search);
  return {
    groups: [...byHeading.values()].filter((group) => group.items.length > 0),
    search: searching?.search ?? null,
    ...(searching?.app ? { searchApp: searching.app } : {}),
  };
};

const sources = new Map<string, CommandSource>();
const listeners = new Set<() => void>();
let contents = mergeSources([]);

const publish = () => {
  contents = mergeSources([...sources.values()]);
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const EMPTY_CONTENTS = contents;

export const useCommandMenuContents = () =>
  useSyncExternalStore(
    subscribe,
    () => contents,
    () => EMPTY_CONTENTS
  );

const NO_GROUPS: readonly CommandMenuGroup[] = [];

const inApp = (
  groups: readonly CommandMenuGroup[],
  app: RailSpace | undefined
): readonly CommandMenuGroup[] =>
  app === undefined
    ? groups
    : groups.map((group) => ({
        ...group,
        items: group.items.map((item) => ({ app, ...item })),
      }));

export function useCommandSource({
  app,
  build,
  scope,
  search,
}: {
  readonly app?: RailSpace;
  readonly build: () => readonly CommandMenuGroup[];
  readonly scope: CommandSourceScope;
  readonly search?: CommandSearch;
}) {
  const id = useId();
  const open = useCommandMenuWanted();
  const groups = open ? inApp(build(), app) : NO_GROUPS;
  const shownSearch = open ? search : undefined;
  useLayoutEffect(() => {
    sources.set(id, {
      ...(app ? { app } : {}),
      groups,
      scope,
      ...(shownSearch ? { search: shownSearch } : {}),
    });
    publish();
  }, [app, id, groups, scope, shownSearch]);
  useLayoutEffect(
    () => () => {
      sources.delete(id);
      publish();
    },
    [id]
  );
}
