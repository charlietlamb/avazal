import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useId, useLayoutEffect, useMemo } from "react";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import type {
  CommandMenuContents,
  CommandMenuGroup,
  CommandSearch,
  CommandSource,
  CommandSourceScope,
} from "@/command-menu/command-menu-types";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";
import { createStore, useStore } from "@/lib/storage/external-store";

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
const contents = createStore(mergeSources([]));

const publish = () => contents.set(mergeSources([...sources.values()]));

export const useCommandMenuContents = () => useStore(contents);

const NO_GROUPS: readonly CommandMenuGroup[] = [];

const tagWithApp = (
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
  /* ⌘K acts on the main surface; a split pane's surface adds no commands. */
  const { inPane } = usePaneScope();
  const open = useCommandMenuWanted() && !inPane;
  const built = open ? build() : NO_GROUPS;
  const groups = useMemo(() => tagWithApp(built, app), [app, built]);
  const shownSearch = open ? search : undefined;
  useLayoutEffect(() => {
    if (inPane) {
      return;
    }
    sources.set(id, {
      ...(app ? { app } : {}),
      groups,
      scope,
      ...(shownSearch ? { search: shownSearch } : {}),
    });
    publish();
  }, [app, id, groups, inPane, scope, shownSearch]);
  useLayoutEffect(
    () => () => {
      sources.delete(id);
      publish();
    },
    [id]
  );
}
