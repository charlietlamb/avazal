import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import { Context, Option } from "effect";
import { AskFirst, RequiredRisk } from "./rpc";
import { PublicTriggersApi } from "./triggers";

class TriggersOnly extends HttpApi.make("triggers").add(PublicTriggersApi) {}

const operations = () => {
  const found = new Map<string, { askFirst: boolean; risk: string }>();
  HttpApi.reflect(TriggersOnly, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      found.set(endpoint.path, {
        askFirst: Option.getOrElse(
          Context.getOption(endpoint.annotations, AskFirst),
          () => false
        ),
        risk: Option.getOrElse(
          Context.getOption(endpoint.annotations, RequiredRisk),
          () => "read"
        ),
      });
    },
  });
  return found;
};

describe("PublicTriggersApi", () => {
  test("offers the nine trigger operations", () => {
    expect([...operations().keys()].sort()).toEqual(
      [
        "create",
        "describe",
        "get",
        "list",
        "pause",
        "remove",
        "run_now",
        "set_enabled",
        "update",
      ].map((action) => `/v1/triggers.${action}`)
    );
  });

  test("asks first on exactly update, remove, run_now and set_enabled", () => {
    const asking = [...operations()]
      .filter(([, { askFirst }]) => askFirst)
      .map(([path]) => path)
      .sort();
    expect(asking).toEqual(
      ["remove", "run_now", "set_enabled", "update"].map(
        (action) => `/v1/triggers.${action}`
      )
    );
  });

  test("reads change nothing and the rest stay in Avazal", () => {
    const risks = operations();
    expect(risks.get("/v1/triggers.list")?.risk).toBe("read");
    expect(risks.get("/v1/triggers.get")?.risk).toBe("read");
    expect(risks.get("/v1/triggers.create")?.risk).toBe("inApp");
  });
});
