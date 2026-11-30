import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import { AvazalApi } from "./avazal-api";

const routes = () => {
  const found: string[] = [];
  HttpApi.reflect(AvazalApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      found.push(`${endpoint.method} ${endpoint.path.replace(/:[^/]+/g, ":")}`);
    },
  });
  return found;
};

describe("AvazalApi", () => {
  test("no two endpoints claim the same method and path shape", () => {
    const all = routes();
    const repeated = all.filter((route, index) => all.indexOf(route) !== index);
    expect(repeated).toEqual([]);
  });
});
