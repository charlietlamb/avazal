import { describe, expect, test } from "bun:test";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Effect, Layer, Option } from "effect";
import type { StoredReceipt } from "../src/repositories/receipt-store";
import {
  firstNoticeBlocks,
  NoticeBlocks,
} from "../src/services/notices/notice-blocks";
import type { NoticeView } from "../src/services/notices/notice-views";

const message = (text: string): BotMessage => ({ text, blocks: [] });

const answering = (text: string, template: string | null) =>
  Layer.succeed(NoticeBlocks, {
    blocks: (receipt) =>
      Effect.succeed(
        template === null ||
          (receipt.effect._tag === "Notify" &&
            receipt.effect.template === template)
          ? Option.some(message(text))
          : Option.none()
      ),
  });

const receiptOf = (template: string) =>
  ({ effect: { _tag: "Notify", template } }) as unknown as StoredReceipt;

const blocksFor = (
  layer: Layer.Layer<NoticeBlocks>,
  template: string
): Promise<Option.Option<string>> =>
  Effect.flatMap(NoticeBlocks, ({ blocks }) =>
    blocks(receiptOf(template), {} as NoticeView)
  ).pipe(
    Effect.map(Option.map(({ text }) => text)),
    Effect.provide(layer),
    Effect.runPromise
  );

describe("firstNoticeBlocks", () => {
  const composed = firstNoticeBlocks([
    answering("draft", "draft_ready"),
    answering("welcome", null),
  ]);

  test("the first provider that answers wins, so Draft still renders draft notices", async () => {
    expect(await blocksFor(composed, "draft_ready")).toEqual(
      Option.some("draft")
    );
  });

  test("a provider that declines falls through to the next", async () => {
    expect(await blocksFor(composed, "welcome")).toEqual(
      Option.some("welcome")
    );
  });

  test("no provider answering leaves the default rendering", async () => {
    const declining = firstNoticeBlocks([
      answering("draft", "draft_ready"),
      answering("welcome", "welcome"),
    ]);
    expect(await blocksFor(declining, "urgent")).toEqual(Option.none());
  });
});
