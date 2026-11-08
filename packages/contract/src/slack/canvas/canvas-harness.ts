import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  SlackCanvasSource,
  SlackCanvasSourceLive,
} from "@avazal/slack/canvas/canvas-source";
import { SlackConfig } from "@avazal/slack/config";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";

const config = (canvasRichWrites: boolean) =>
  Layer.effect(
    SlackConfig,
    Effect.map(SlackFake, (fake) => ({
      apiUrl: fake.apiUrl,
      appId: Option.none(),
      appListed: true,
      canvasRichWrites,
      appToken: Option.none(),
      signingSecret: Option.none(),
      socketMode: false,
    }))
  );
const canvasTestLayer = (canvasRichWrites: boolean) =>
  SlackCanvasSourceLive.pipe(
    Layer.provideMerge(SlackWireLive),
    Layer.provideMerge(
      Layer.mergeAll(config(canvasRichWrites), RateBudgetsUnlimited)
    ),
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
