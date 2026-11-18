import { describe, expect, test } from "bun:test";
import { labelDrift } from "../src/domain/label-drift";

const ids = (...values: string[]) => new Set(values);

describe("labelDrift", () => {
  test("removes labels Gmail dropped and adds labels Gmail gained, skipping refetched messages", () => {
    expect(
      labelDrift(
        [
          {
            label: "UNREAD",
            inGmail: ids("b", "unknown"),
            stored: ids("a", "b", "fresh"),
            storedWithout: ids(),
          },
          {
            label: "INBOX",
            inGmail: ids("a", "c"),
            stored: ids("a"),
            storedWithout: ids("c", "fresh"),
          },
        ],
        ids("fresh")
      )
    ).toEqual([
      { providerMessageId: "a", added: [], removed: ["UNREAD"] },
      { providerMessageId: "c", added: ["INBOX"], removed: [] },
    ]);
  });

  test("finds nothing when stored labels match Gmail", () => {
    expect(
      labelDrift(
        [
          {
            label: "UNREAD",
            inGmail: ids("a"),
            stored: ids("a"),
            storedWithout: ids(),
          },
        ],
        ids()
      )
    ).toEqual([]);
  });
});
