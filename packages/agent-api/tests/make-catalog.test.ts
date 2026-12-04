import { describe, expect, test } from "bun:test";
import { asksFirst } from "../src/asks-first";
import { makeCatalog } from "../src/make-catalog";
import { resourceTemplates } from "../src/mcp-resources";
import { ToyApi, toyScope } from "./toy-api";

const catalog = makeCatalog(ToyApi, { base: "/v1", scope: toyScope });

describe("makeCatalog", () => {
  test("derives one operation per POST endpoint of any HttpApi", () => {
    const [operation] = catalog.publicOperations();
    expect(catalog.publicOperations()).toHaveLength(1);
    expect(operation).toMatchObject({
      name: "pings_list",
      path: "/v1/pings.list",
      title: "List pings",
      risk: "read",
      scope: "pings:read",
      resource: "pings",
      askFirst: false,
      personOnly: false,
    });
    expect(operation?.inputSchema.properties).toHaveProperty("limit");
    expect(operation?.outputSchema?.required).toEqual(["items"]);
  });

  test("looks operations up by name and scope by path", () => {
    expect(catalog.operationNamed("pings_list")._tag).toBe("Some");
    expect(catalog.operationNamed("missing")._tag).toBe("None");
    expect(catalog.requiredScopes().get("/v1/pings.list")).toBe("pings:read");
    expect(catalog.operationsAt("read")).toEqual(["pings_list"]);
    expect(catalog.operationsAt("outward")).toEqual([]);
  });

  test("feeds resource templates and ask-first checks", () => {
    const [template] = resourceTemplates(catalog.agentOperations());
    expect(template).toMatchObject({ kind: "pings", params: [] });
    const [operation] = catalog.publicOperations();
    expect(operation && asksFirst(operation, {})).toBe(false);
  });
});
