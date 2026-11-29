import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { Block, MessageBlocks } from "./blocks";

const decodeBlock = Schema.decodeUnknownEither(Block);
const decodeMessage = Schema.decodeUnknownEither(MessageBlocks);

const button = (overrides: object = {}) => ({
  type: "button",
  text: { type: "plain_text", text: "Claim" },
  action_id: "Call:claim",
  value: "{}",
  ...overrides,
});

describe("Block", () => {
  test("limits header text to 150 characters", () => {
    const header = (text: string) => ({
      type: "header",
      text: { type: "plain_text", text },
    });
    expect(Either.isRight(decodeBlock(header("a".repeat(150))))).toBe(true);
    expect(Either.isLeft(decodeBlock(header("a".repeat(151))))).toBe(true);
  });

  test("limits section text to 3000 characters", () => {
    const section = (text: string) => ({
      type: "section",
      text: { type: "mrkdwn", text },
    });
    expect(Either.isRight(decodeBlock(section("a".repeat(3000))))).toBe(true);
    expect(Either.isLeft(decodeBlock(section("a".repeat(3001))))).toBe(true);
  });

  test("limits button text, action id and value", () => {
    const actions = (element: object) => ({
      type: "actions",
      elements: [element],
    });
    expect(Either.isRight(decodeBlock(actions(button())))).toBe(true);
    expect(
      Either.isLeft(
        decodeBlock(
          actions(
            button({ text: { type: "plain_text", text: "a".repeat(76) } })
          )
        )
      )
    ).toBe(true);
    expect(
      Either.isLeft(
        decodeBlock(actions(button({ action_id: "a".repeat(256) })))
      )
    ).toBe(true);
    expect(
      Either.isLeft(decodeBlock(actions(button({ value: "a".repeat(2001) }))))
    ).toBe(true);
  });

  test("limits actions to 25 elements and context to 10", () => {
    expect(
      Either.isLeft(
        decodeBlock({
          type: "actions",
          elements: Array.from({ length: 26 }, () => button()),
        })
      )
    ).toBe(true);
    expect(
      Either.isLeft(
        decodeBlock({
          type: "context",
          elements: Array.from({ length: 11 }, () => ({
            type: "mrkdwn",
            text: "a",
          })),
        })
      )
    ).toBe(true);
  });

  test("limits a message to 50 blocks", () => {
    const divider = { type: "divider" };
    expect(
      Either.isRight(decodeMessage(Array.from({ length: 50 }, () => divider)))
    ).toBe(true);
    expect(
      Either.isLeft(decodeMessage(Array.from({ length: 51 }, () => divider)))
    ).toBe(true);
  });
});
