import { useId, useLayoutEffect, useSyncExternalStore } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import type {
  CommandMenuContents,
  CommandMenuGroup,
  CommandSearch,
  CommandSource,
  CommandSourceScope,
} from "@/command-menu/command-menu-types";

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
  return {
    groups: [...byHeading.values()].filter((group) => group.items.length > 0),
    search: ordered.find((source) => source.search)?.search ?? null,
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

export function useCommandSource({
  build,
  scope,
  search,
}: {
  readonly build: () => readonly CommandMenuGroup[];
  readonly scope: CommandSourceScope;
  readonly search?: CommandSearch;
}) {
  const id = useId();
  const open = useCommandMenuOpen();
  const groups = open ? build() : NO_GROUPS;
  const shownSearch = open ? search : undefined;
  useLayoutEffect(() => {
    sources.set(id, {
      groups,
      scope,
      ...(shownSearch ? { search: shownSearch } : {}),
    });
    publish();
  }, [id, groups, scope, shownSearch]);
  useLayoutEffect(
    () => () => {
      sources.delete(id);
      publish();
    },
    [id]
  );
}
