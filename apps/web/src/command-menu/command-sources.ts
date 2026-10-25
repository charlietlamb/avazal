import { useId, useLayoutEffect, useSyncExternalStore } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import type {
  CommandMenuContents,
  CommandMenuGroup,
  CommandSource,
  CommandSourceScope,
} from "@/command-menu/command-menu-types";

const DEFAULT_PLACEHOLDER = "Type a command";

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
      heading: group.heading,
      items: [...(merged?.items ?? []), ...group.items],
    });
  }
  return {
    groups: [...byHeading.values()].filter((group) => group.items.length > 0),
    placeholder:
      ordered.find((source) => source.placeholder !== undefined)?.placeholder ??
      DEFAULT_PLACEHOLDER,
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
  placeholder,
  scope,
}: {
  readonly build: () => readonly CommandMenuGroup[];
  readonly placeholder?: string;
  readonly scope: CommandSourceScope;
}) {
  const id = useId();
  const open = useCommandMenuOpen();
  const groups = open ? build() : NO_GROUPS;
  useLayoutEffect(() => {
    sources.set(id, { groups, scope, ...(placeholder ? { placeholder } : {}) });
    publish();
  }, [id, groups, placeholder, scope]);
  useLayoutEffect(
    () => () => {
      sources.delete(id);
      publish();
    },
    [id]
  );
}
