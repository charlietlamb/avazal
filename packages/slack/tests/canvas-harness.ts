import { RateBudgets } from "@avazal/chat/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted } from "effect";
import { SlackCanvasSource, SlackCanvasSourceLive } from "../src/canvas-source";
import { SlackConfig } from "../src/config";
import { SlackWireLive } from "../src/wire";

const NoBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);
const config = (canvasRichWrites: boolean) =>
  Layer.effect(
    SlackConfig,
    Effect.map(SlackFake, (fake) => ({
      apiUrl: fake.apiUrl,
      appId: Option.none(),
      appListed: true,
      canvasRichWrites,
      appToken: Option.none(),
      botToken: Option.none(),
      signingSecret: Option.none(),
      socketMode: false,
    }))
  );
const canvasTestLayer = (canvasRichWrites: boolean) =>
  SlackCanvasSourceLive.pipe(
    Layer.provideMerge(SlackWireLive),
    Layer.provideMerge(Layer.mergeAll(config(canvasRichWrites), NoBudget)),
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.scoped(SlackFake, makeSlackFake()),
        FetchHttpClient.layer
      )
    )
  );
export const CanvasTestLive = canvasTestLayer(true);
export const PlainCanvasTestLive = canvasTestLayer(false);
export const canvasFixture = (
  markdown = "# Plan\n\nBefore",
  loseNextResponse = false,
  exportMarkdown?: string,
  renameLagReads = 0
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const source = yield* SlackCanvasSource;
    const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice, [
      "canvases:read",
      "canvases:write",
    ]);
    const id = yield* fake.surfaces.addCanvas({
      title: "Plan",
      html: "<p>Before</p>",
      markdown,
      user: DEFAULT_WORKSPACE.alice,
      loseNextResponse,
      renameLagReads,
      ...(exportMarkdown === undefined ? {} : { exportMarkdown }),
    });
    return {
      fake,
      source,
      id,
      caller: { token: Redacted.make(token), teamId: DEFAULT_WORKSPACE.team },
      base: { title: "Plan", markdown },
    };
  });
