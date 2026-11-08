import { expect, test } from "bun:test";
import { FeaturedWorkflowCommand } from "@avazal/schema/chat/featured-workflows";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either, Schema } from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../src/provider/reads/slack-surfaces";
import { retriesSafely } from "../src/transport/tiers";

const channel = ExternalId.make("C1");
const workflows = [
  { id: "Ft2", title: "Second" },
  { id: "Ft1", title: "First" },
];
const setup = (response: unknown) => {
  const requests: { method: string; params: unknown }[] = [];
  const call: SurfaceDeps["call"] = (method, params, schema) =>
    Effect.gen(function* () {
      requests.push({ method, params });
      return {
        result: yield* Schema.decodeUnknown(schema)(response).pipe(
          Effect.orDie
        ),
        self: ExternalId.make("U1"),
      };
    });
  return {
    requests,
    surfaces: makeSurfaces({
      call,
      download: () => Effect.succeed(""),
      listed: true,
    }),
  };
};

test("featured listing selects exact channel and preserves Slack order", async () => {
  const { surfaces, requests } = setup({
    featured_workflows: [
      { channel_id: "C2", triggers: [] },
      { channel_id: "C1", triggers: workflows },
    ],
  });
  expect(await Effect.runPromise(surfaces.featuredWorkflows(channel))).toEqual(
    workflows
  );
  expect(requests).toEqual([
    { method: "workflows.featured.list", params: { channel_ids: "C1" } },
  ]);
});

test("omitted channel is a failure, never an invented empty list", async () => {
  const { surfaces } = setup({ featured_workflows: [] });
  const result = await Effect.runPromise(
    Effect.either(surfaces.featuredWorkflows(channel))
  );
  expect(Either.isLeft(result) && result.left._tag).toBe("Rejected");
});

test("featured writes use exact method and preserve empty replacement", async () => {
  for (const [tag, method] of [
    ["Add", "add"],
    ["Remove", "remove"],
    ["Set", "set"],
  ] as const) {
    const { surfaces, requests } = setup({});
    const command = Schema.decodeUnknownSync(FeaturedWorkflowCommand)({
      _tag: tag,
      triggerIds: tag === "Set" ? [] : ["Ft1"],
    });
    await Effect.runPromise(surfaces.mutateFeaturedWorkflows(channel, command));
    expect(requests).toEqual([
      {
        method: `workflows.featured.${method}`,
        params: {
          channel_id: "C1",
          trigger_ids: JSON.stringify(command.triggerIds),
        },
      },
    ]);
  }
});

test("featured commands reject duplicate, excessive, invalid and empty add IDs", () => {
  const decode = Schema.decodeUnknownEither(FeaturedWorkflowCommand);
  for (const triggerIds of [
    [],
    ["Ft1", "Ft1"],
    ["bad,id"],
    Array.from({ length: 16 }, (_, i) => `Ft${i}`),
  ]) {
    expect(Either.isLeft(decode({ _tag: "Add", triggerIds }))).toBe(true);
  }
  expect(Either.isRight(decode({ _tag: "Set", triggerIds: [] }))).toBe(true);
});

test("featured mutations never retry automatically", () => {
  expect(retriesSafely("workflows.featured.list")).toBe(true);
  for (const method of [
    "workflows.featured.add",
    "workflows.featured.remove",
    "workflows.featured.set",
  ] as const) {
    expect(retriesSafely(method)).toBe(false);
  }
});
