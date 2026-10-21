import { describe, expect, test } from "bun:test";
import { apiProxyHandlers } from "./proxy";

describe("apiProxyHandlers", () => {
  test("forwards every method the API uses, including PATCH", () => {
    expect(Object.keys(apiProxyHandlers).sort()).toEqual([
      "DELETE",
      "GET",
      "PATCH",
      "POST",
      "PUT",
    ]);
  });
});
