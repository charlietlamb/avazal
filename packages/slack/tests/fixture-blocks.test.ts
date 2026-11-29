import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { BotMessage } from "@avazal/schema/slack/messages";
import { HomeView, ModalView } from "@avazal/schema/slack/views";
import { Either, Schema } from "effect";

const DIRECTORY = new URL("../fixtures/blocks/", import.meta.url);

const problemOf =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (json: unknown) =>
    Either.match(
      Schema.decodeUnknownEither(schema, { onExcessProperty: "error" })(json),
      { onLeft: String, onRight: () => "ok" }
    );

const SCHEMAS = {
  home: problemOf(HomeView),
  modal: problemOf(ModalView),
  dm: problemOf(BotMessage),
} as const;

const kindOf = (name: string) => {
  const prefix = name.replace(".json", "").split("-")[0];
  return prefix === "home" || prefix === "modal" || prefix === "dm"
    ? prefix
    : undefined;
};

const fixtures = readdirSync(DIRECTORY)
  .filter((name) => name.endsWith(".json"))
  .toSorted();

describe("Block Kit fixtures", () => {
  test("every fixture is a home, modal or dm layout", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    expect(fixtures.filter((name) => kindOf(name) === undefined)).toEqual([]);
  });

  test.each(fixtures)("%s decodes with its schema", async (name) => {
    const kind = kindOf(name);
    if (kind === undefined) {
      return;
    }
    const json: unknown = JSON.parse(
      await Bun.file(new URL(name, DIRECTORY)).text()
    );
    expect(SCHEMAS[kind](json)).toBe("ok");
  });
});

const header = (text: string, block_id?: string) => ({
  type: "header",
  text: { type: "plain_text", text },
  ...(block_id === undefined ? {} : { block_id }),
});

const button = (action_id: string, value: string) => ({
  type: "actions",
  elements: [
    {
      type: "button",
      action_id,
      text: { type: "plain_text", text: "Done" },
      value,
    },
  ],
});

const home = (blocks: readonly unknown[]) => ({ type: "home", blocks });

describe("Block Kit limits", () => {
  test("a header is at most 150 characters", () => {
    expect(SCHEMAS.home(home([header("h".repeat(150))]))).toBe("ok");
    expect(SCHEMAS.home(home([header("h".repeat(151))]))).not.toBe("ok");
  });

  test("a button value is at most 2,000 characters", () => {
    expect(SCHEMAS.home(home([button("a", "v".repeat(2000))]))).toBe("ok");
    expect(SCHEMAS.home(home([button("a", "v".repeat(2001))]))).not.toBe("ok");
  });

  test("block and action ids are unique within a view", () => {
    expect(SCHEMAS.home(home([button("a", "1"), button("b", "2")]))).toBe("ok");
    expect(SCHEMAS.home(home([button("a", "1"), button("a", "2")]))).not.toBe(
      "ok"
    );
    expect(
      SCHEMAS.home(home([header("x", "same"), header("y", "same")]))
    ).not.toBe("ok");
  });

  test("Home holds 100 blocks and a message 50", () => {
    const blocks = (count: number) =>
      Array.from({ length: count }, () => ({ type: "divider" }));
    expect(SCHEMAS.home(home(blocks(100)))).toBe("ok");
    expect(SCHEMAS.home(home(blocks(101)))).not.toBe("ok");
    expect(SCHEMAS.dm({ text: "t", blocks: blocks(50) })).toBe("ok");
    expect(SCHEMAS.dm({ text: "t", blocks: blocks(51) })).not.toBe("ok");
  });

  test("a modal title is at most 24 characters", () => {
    const modal = (title: string) => ({
      type: "modal",
      title: { type: "plain_text", text: title },
      blocks: [],
    });
    expect(SCHEMAS.modal(modal("t".repeat(24)))).toBe("ok");
    expect(SCHEMAS.modal(modal("t".repeat(25)))).not.toBe("ok");
  });
});
