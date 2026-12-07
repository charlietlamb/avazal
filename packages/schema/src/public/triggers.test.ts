import { describe, expect, test } from "bun:test";
import {
  AskFirst,
  RequiredRisk,
  ResourceKind,
} from "@avazal/agent-api/operation-annotations";
import { HttpApi } from "@effect/platform";
import { Context, Option } from "effect";
import { RequiredScope, rpcPath } from "./rpc";
import { PublicTriggersApi } from "./triggers";

class TriggersOnly extends HttpApi.make("triggers").add(PublicTriggersApi) {}

const operations = () => {
  const found = new Map<
    string,
    {
      askFirst: boolean;
      resource: string | null;
      risk: string;
      scope: unknown;
    }
  >();
  HttpApi.reflect(TriggersOnly, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      const read = <I, T>(tag: Context.Tag<I, T>, fallback: T) =>
        Option.getOrElse(
          Context.getOption(endpoint.annotations, tag),
          () => fallback
        );
      found.set(endpoint.path, {
        askFirst: read(AskFirst, false),
        resource: read(ResourceKind, null),
        risk: read(RequiredRisk, "read"),
        scope: Context.getOption(endpoint.annotations, RequiredScope).pipe(
          Option.getOrUndefined
        ),
      });
    },
  });
  return found;
};

const path = (action: string) => rpcPath("triggers", action);

describe("PublicTriggersApi", () => {
  test("offers the seven trigger operations", () => {
    expect([...operations().keys()].sort()).toEqual(
      ["create", "delete", "describe", "get", "list", "run", "update"].map(path)
    );
  });

  test("asks first on exactly update, delete and run", () => {
    const asking = [...operations()]
      .filter(([, { askFirst }]) => askFirst)
      .map(([operationPath]) => operationPath)
      .sort();
    expect(asking).toEqual(["delete", "run", "update"].map(path));
  });

  test("reads change nothing and the rest stay in Avazal", () => {
    const found = operations();
    expect(found.get(path("list"))?.risk).toBe("read");
    expect(found.get(path("get"))?.risk).toBe("read");
    expect(found.get(path("create"))?.risk).toBe("inApp");
  });

  test("reads need automations:read and writes automations:write", () => {
    const found = operations();
    expect(found.get(path("list"))?.scope).toBe("automations:read");
    expect(found.get(path("get"))?.scope).toBe("automations:read");
    for (const action of ["create", "update", "delete", "run", "describe"]) {
      expect(found.get(path(action))?.scope).toBe("automations:write");
    }
  });

  test("get is the triggers resource", () => {
    expect(operations().get(path("get"))?.resource).toBe("triggers");
  });
});
