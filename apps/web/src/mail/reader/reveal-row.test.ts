import { describe, expect, test } from "bun:test";
import {
  type RowTarget,
  registerRowMounter,
  revealRow,
} from "@/mail/reader/reveal-row";

const rows = (ids: readonly string[]) => {
  const calls: string[] = [];
  const find = (id: string): RowTarget | null =>
    ids.includes(id)
      ? {
          focus: (options) =>
            calls.push(`focus ${id} preventScroll=${options.preventScroll}`),
          scrollIntoView: (options) =>
            calls.push(`scroll ${id} ${options.block}`),
        }
      : null;
  return { calls, find };
};

describe("revealRow", () => {
  test("moves real focus to the cursor row and scrolls it into view", () => {
    const list = rows(["first", "second"]);
    revealRow("second", list.find);
    expect(list.calls).toEqual([
      "focus second preventScroll=true",
      "scroll second nearest",
    ]);
  });

  test("asks the virtual list to mount a row that is scrolled away", () => {
    const mounted: string[] = [];
    const list = rows(["first"]);
    const find = (id: string) =>
      mounted.includes(id) ? rows([id]).find(id) : list.find(id);
    const unregister = registerRowMounter((id) => mounted.push(id));
    revealRow("far", find);
    unregister();
    revealRow("further", find);
    expect(mounted).toEqual(["far"]);
  });

  test("leaves focus alone when there is no cursor or the row is gone", () => {
    const list = rows(["first"]);
    revealRow(null, list.find);
    revealRow("archived", list.find);
    expect(list.calls).toEqual([]);
  });
});
