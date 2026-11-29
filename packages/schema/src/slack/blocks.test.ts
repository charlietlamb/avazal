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

const raw = (text: string) => ({ type: "raw_text", text });
const richCell = (text: string) => ({
  type: "rich_text",
  elements: [{ type: "rich_text_section", elements: [{ type: "text", text }] }],
});
const table = (rows: readonly (readonly object[])[], block_id?: string) => ({
  type: "data_table",
  caption: "Owed",
  rows,
  block_id,
});

describe("DataTableBlock", () => {
  test("every row has the same number of cells", () => {
    expect(
      Either.isRight(
        decodeBlock(
          table([
            [raw("a"), raw("b")],
            [raw("c"), raw("d")],
          ])
        )
      )
    ).toBe(true);
    expect(
      Either.isLeft(decodeBlock(table([[raw("a"), raw("b")], [raw("c")]])))
    ).toBe(true);
  });

  test("caps raw, number, rich text and action cell text at 20,000 per table", () => {
    const rows = (body: number) => [
      [raw("h"), raw("h"), raw("h"), raw("h")],
      [
        raw("a".repeat(body)),
        { type: "raw_number", value: 1, text: "1" },
        richCell("r"),
        { type: "action_cell", element: button() },
      ],
    ];
    const counted = 4 + 1 + 1 + "Claim".length;
    expect(Either.isRight(decodeBlock(table(rows(20_000 - counted))))).toBe(
      true
    );
    expect(Either.isLeft(decodeBlock(table(rows(20_001 - counted))))).toBe(
      true
    );
  });

  test("caps table cell text at 20,000 per message, summed across tables", () => {
    const sized = (body: number, id: string) =>
      table([[raw("h")], [raw("a".repeat(body))]], id);
    expect(
      Either.isRight(decodeMessage([sized(9999, "x"), sized(9999, "y")]))
    ).toBe(true);
    expect(
      Either.isLeft(decodeMessage([sized(9999, "x"), sized(10_000, "y")]))
    ).toBe(true);
  });

  test("the header row has no rich_text cells", () => {
    expect(
      Either.isRight(decodeBlock(table([[raw("h")], [richCell("b")]])))
    ).toBe(true);
    expect(
      Either.isLeft(decodeBlock(table([[richCell("h")], [raw("b")]])))
    ).toBe(true);
  });
});
