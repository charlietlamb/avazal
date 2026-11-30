import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Node = Record<string, unknown>;

const FIXTURES = join(import.meta.dir, "../../fixtures/blocks");

const fixtures = readdirSync(FIXTURES)
  .filter((name) => name.endsWith(".json"))
  .map((name) => ({
    name,
    surface: JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as Node,
  }));

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nodes = (value: unknown): Node[] => {
  if (Array.isArray(value)) {
    return value.flatMap(nodes);
  }
  if (!isNode(value)) {
    return [];
  }
  return [value, ...Object.values(value).flatMap(nodes)];
};

const textOf = (value: unknown) =>
  isNode(value) && typeof value.text === "string" ? value.text : "";

const list = (value: unknown): Node[] =>
  Array.isArray(value) ? value.filter(isNode) : [];

const over = (path: string, value: string | readonly unknown[], max: number) =>
  value.length > max ? [`${path} is ${value.length}, max ${max}`] : [];

const OPTION_LIMITS: Record<string, number> = {
  checkboxes: 10,
  radio_buttons: 10,
  static_select: 100,
  multi_static_select: 100,
  overflow: 5,
};

const elementProblems = (element: Node): string[] => {
  const type = String(element.type);
  const options = list(element.options);
  return [
    ...(typeof element.action_id === "string"
      ? over(`${type}.action_id`, element.action_id, 255)
      : []),
    ...(type === "button"
      ? [
          ...over("button.text", textOf(element.text), 75),
          ...over("button.value", String(element.value ?? ""), 2000),
          ...over("button.url", String(element.url ?? ""), 3000),
        ]
      : []),
    ...(type in OPTION_LIMITS
      ? over(`${type}.options`, options, OPTION_LIMITS[type] ?? 0)
      : []),
    ...[
      ...options,
      ...(isNode(element.initial_option) ? [element.initial_option] : []),
    ].flatMap((option) => [
      ...over(`${type} option text`, textOf(option.text), 75),
      ...over(`${type} option value`, String(option.value ?? ""), 150),
    ]),
    ...over(`${type}.placeholder`, textOf(element.placeholder), 150),
  ];
};

const blockProblems = (block: Node): string[] => {
  const type = String(block.type);
  const elements = list(block.elements);
  const actionIds = elements
    .map((element) => element.action_id)
    .filter((id) => typeof id === "string");
  return [
    ...over(`${type}.block_id`, String(block.block_id ?? ""), 255),
    ...(type === "section"
      ? [
          ...over("section.text", textOf(block.text), 3000),
          ...over("section.fields", list(block.fields), 10),
          ...list(block.fields).flatMap((field) =>
            over("section field", textOf(field), 2000)
          ),
        ]
      : []),
    ...(type === "header" ? over("header.text", textOf(block.text), 150) : []),
    ...(type === "context" ? over("context.elements", elements, 10) : []),
    ...(type === "actions" ? over("actions.elements", elements, 25) : []),
    ...(type === "input"
      ? [
          ...over("input.label", textOf(block.label), 2000),
          ...over("input.hint", textOf(block.hint), 2000),
        ]
      : []),
    ...(new Set(actionIds).size === actionIds.length
      ? []
      : [`${type} ${String(block.block_id)} repeats an action_id`]),
  ];
};

const surfaceProblems = (surface: Node): string[] => {
  const blocks = list(surface.blocks);
  const isView = surface.type === "modal" || surface.type === "home";
  const blockIds = blocks
    .map((block) => block.block_id)
    .filter((id) => typeof id === "string");
  return [
    ...over("blocks", blocks, isView ? 100 : 50),
    ...(isView
      ? [
          ...over(
            "private_metadata",
            String(surface.private_metadata ?? ""),
            3000
          ),
          ...over("callback_id", String(surface.callback_id ?? ""), 255),
        ]
      : []),
    ...(surface.type === "modal"
      ? [
          ...over("modal.title", textOf(surface.title), 24),
          ...over("modal.submit", textOf(surface.submit), 24),
          ...over("modal.close", textOf(surface.close), 24),
        ]
      : []),
    ...(isView || textOf(surface).length > 0
      ? []
      : ["a message without fallback text notifies as an empty push"]),
    ...(new Set(blockIds).size === blockIds.length
      ? []
      : ["block_id repeats within the surface"]),
    ...blocks.flatMap(blockProblems),
    ...nodes(blocks)
      .filter((node) => typeof node.action_id === "string")
      .flatMap(elementProblems),
  ];
};

describe("Block Kit fixtures stay inside Slack's limits", () => {
  test("every layout has a fixture", () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  test.each(
    fixtures.map(({ name, surface }) => [name, surface] as const)
  )("%s", (_name, surface) => {
    expect(surfaceProblems(surface)).toEqual([]);
  });
});

describe("the limit checks catch a breach", () => {
  test("an over-long modal title, a repeated block_id and an 11-option radio group", () => {
    const radio = {
      type: "radio_buttons",
      action_id: "pick",
      options: Array.from({ length: 11 }, (_, index) => ({
        text: { type: "plain_text", text: `Option ${index}` },
        value: String(index),
      })),
    };
    expect(
      surfaceProblems({
        type: "modal",
        callback_id: "shortcut",
        title: { type: "plain_text", text: "A title that is far too long" },
        blocks: [
          {
            type: "input",
            block_id: "a",
            label: { type: "plain_text", text: "A" },
            element: radio,
          },
          { type: "divider", block_id: "a" },
        ],
      })
    ).toEqual([
      "modal.title is 28, max 24",
      "block_id repeats within the surface",
      "radio_buttons.options is 11, max 10",
    ]);
  });

  test("a message with no fallback text and 51 blocks", () => {
    const blocks = Array.from({ length: 51 }, () => ({ type: "divider" }));
    expect(surfaceProblems({ blocks })).toEqual([
      "blocks is 51, max 50",
      "a message without fallback text notifies as an empty push",
    ]);
  });
});
