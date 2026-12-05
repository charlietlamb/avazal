import { describe, expect, test } from "bun:test";
import { ConfigProvider, DateTime, Effect, Layer } from "effect";
import { SourceId } from "../../../src/schema/ids";
import {
  SourceAdapters,
  SourceAdaptersLive,
} from "../../../src/sources/source-adapters";
import opened from "./fixtures/pull_request.opened.json";

const mapWith = (env: Record<string, string>) =>
  Effect.runPromise(
    Effect.flatMap(SourceAdapters, ({ github }) =>
      github.map(
        {
          body: { ...opened, sender: { login: "avazal[bot]", type: "Bot" } },
          deliveryId: "dlv_1",
          headers: { "x-github-event": "pull_request" },
          receivedAt: DateTime.unsafeMake(Date.UTC(2026, 11, 4)),
          sourceId: SourceId.make("src_github"),
        },
        { mapping: undefined }
      )
    ).pipe(
      Effect.provide(
        SourceAdaptersLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(
              ConfigProvider.fromMap(new Map(Object.entries(env)))
            )
          )
        )
      )
    )
  );

describe("live source adapters", () => {
  test("with GITHUB_APP_SLUG set, events from our own app are dropped", async () => {
    expect(await mapWith({ GITHUB_APP_SLUG: "avazal" })).toEqual([]);
  });

  test("without GITHUB_APP_SLUG the registry still builds and maps", async () => {
    expect(await mapWith({})).toHaveLength(1);
  });
});
