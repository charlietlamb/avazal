import { describe, expect, test } from "bun:test";
import { specOf, titleOf } from "./spec";

describe("API reference pages", () => {
  const operations = Object.values(specOf().paths).map(({ post }) => post);

  test("every operation has its own short title", () => {
    const titles = operations.map(({ operationId }) => titleOf(operationId));
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.filter((title) => title.split(" ").length > 3)).toEqual([]);
  });

  test("titles name the verb and the concept", () => {
    expect(titleOf("messages.list")).toBe("List Messages");
    expect(titleOf("people.get")).toBe("Get Person");
    expect(titleOf("events.find_time")).toBe("Find Time");
  });
});
