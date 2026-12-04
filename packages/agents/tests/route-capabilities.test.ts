import { describe, expect, test } from "bun:test";
import { capy } from "@avazal/harnesses/capy/capy";
import { claude } from "@avazal/harnesses/claude/claude";
import { codex } from "@avazal/harnesses/codex/codex-agents";
import { cursor } from "@avazal/harnesses/cursor/cursor";
import { devin } from "@avazal/harnesses/devin/devin";
import { fakeHarness } from "@avazal/harnesses/fake/fake";
import type { Harness } from "@avazal/harnesses/harness";
import { hoplite } from "@avazal/harnesses/hoplite/hoplite";
import { ROUTES, routeOf } from "@avazal/schema/agents/runs/routes";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Option, Redacted } from "effect";

const HTTP_HARNESSES: readonly Harness[] = [
  capy,
  claude,
  codex,
  cursor,
  devin,
  hoplite,
  fakeHarness(),
];

const clientOf = (harness: Harness) =>
  Effect.runPromise(
    harness
      .http(Effect.succeed(Redacted.make("sk-test")))
      .pipe(Effect.provide(FetchHttpClient.layer))
  );

describe("route capabilities", () => {
  for (const harness of HTTP_HARNESSES) {
    test(`${harness.id} implements what its key route claims`, async () => {
      const route = routeOf(harness.id, "key");
      expect(Option.isSome(route)).toBe(true);
      const capabilities = Option.getOrThrow(route);
      const client = await clientOf(harness);
      expect(typeof client.probe).toBe("object");
      expect(typeof client.start).toBe("function");
      if (["stream", "poll"].includes(capabilities.transport)) {
        expect(typeof client.events).toBe("function");
      }
      expect(typeof client.send).toBe("function");
      if (capabilities.delivery.includes("interrupt")) {
        expect(typeof client.cancel).toBe("function");
      }
    });
  }

  test("every harness with a key route has an HTTP client here", () => {
    const keyed = Object.entries(ROUTES)
      .filter(([, routes]) => "key" in routes)
      .map(([id]) => id)
      .sort();
    expect<string[]>(HTTP_HARNESSES.map(({ id }) => id).sort()).toEqual(keyed);
  });

  test("Codex streams over its API key, steers and interrupts", () => {
    expect(routeOf("codex", "key")).toEqual(
      Option.some({
        transport: "stream",
        delivery: ["steer", "interrupt"],
        steps: true,
      })
    );
    expect(codex.repositories).toBe("github");
  });
});
