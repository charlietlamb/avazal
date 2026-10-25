import { describe, expect, test } from "bun:test";
import type {
  CommandMenuGroup,
  CommandSource,
} from "@/command-menu/command-menu-types";
import { mergeSources } from "@/command-menu/command-sources";

const NOOP = () => undefined;

const group = (heading: string, ...keys: string[]): CommandMenuGroup => ({
  heading,
  items: keys.map((key) => ({
    key,
    label: key,
    hint: null,
    icon: null,
    keywords: [key],
    onSelect: NOOP,
  })),
});

const shape = (sources: readonly CommandSource[]) => {
  const merged = mergeSources(sources);
  return {
    placeholder: merged.placeholder,
    groups: merged.groups.map((entry) => [
      entry.heading,
      entry.items.map((item) => item.key),
    ]),
  };
};

const GLOBAL: CommandSource = {
  scope: "global",
  groups: [group("Actions", "space:chat", "settings.open")],
};

describe("mergeSources", () => {
  test("puts the space's commands before the global ones under a shared heading", () => {
    expect(
      shape([
        GLOBAL,
        {
          scope: "space",
          placeholder: "Type a command or search threads",
          groups: [
            group("Actions", "action:compose.open"),
            group("Threads", "thread:t1"),
          ],
        },
      ])
    ).toEqual({
      placeholder: "Type a command or search threads",
      groups: [
        ["Actions", ["action:compose.open", "space:chat", "settings.open"]],
        ["Threads", ["thread:t1"]],
      ],
    });
  });

  test("shows only the global commands with the default placeholder outside a space", () => {
    expect(shape([GLOBAL])).toEqual({
      placeholder: "Type a command",
      groups: [["Actions", ["space:chat", "settings.open"]]],
    });
  });

  test("drops groups that have nothing to show", () => {
    expect(
      shape([
        GLOBAL,
        {
          scope: "space",
          groups: [group("Conversations"), group("Search")],
        },
      ]).groups
    ).toEqual([["Actions", ["space:chat", "settings.open"]]]);
  });
});
