import { expect, test } from "bun:test";
import { slackBlocks } from "./slack-blocks";

const text = (text: string) => ({ type: "plain_text", text });
test("preserves container children and collapse settings", () => {
  const [block] = slackBlocks([
    {
      type: "container",
      title: text("Review"),
      is_collapsible: true,
      default_collapsed: true,
      child_blocks: [{ type: "section", text: text("Content") }],
    },
  ]);
  expect(block).toMatchObject({
    kind: "container",
    collapsed: true,
    collapsible: true,
    blocks: [{ kind: "text" }],
  });
});
test("preserves card actions and carousel cards", () => {
  const card = {
    type: "card",
    title: text("Northwind"),
    actions: [
      { type: "button", text: text("Open"), url: "https://example.com" },
    ],
  };
  expect(
    slackBlocks([card, { type: "carousel", elements: [card] }])
  ).toMatchObject([
    { kind: "card", controls: [{ kind: "button" }] },
    { kind: "carousel", cards: [{ kind: "card" }] },
  ]);
});
test("decodes feedback without losing action IDs or values", () => {
  expect(
    slackBlocks([
      {
        type: "context_actions",
        block_id: "feedback",
        elements: [
          {
            type: "feedback_buttons",
            action_id: "rate",
            positive_button: { text: text("Good"), value: "yes" },
            negative_button: { text: text("Bad"), value: "no" },
          },
        ],
      },
    ])
  ).toMatchObject([
    {
      kind: "actions",
      controls: [
        {
          kind: "button",
          button: {
            action: { actionId: "rate", blockId: "feedback", value: "yes" },
          },
        },
        { kind: "button", button: { action: { value: "no" } } },
      ],
    },
  ]);
});
test("renders data tables and all four chart kinds", () => {
  expect(
    slackBlocks([
      {
        type: "data_table",
        caption: "Revenue",
        rows: [
          [{ type: "raw_text", text: "Total" }],
          [{ type: "raw_number", value: 1200, text: "$1,200" }],
        ],
      },
    ])[0]?.kind
  ).toBe("data_table");
  for (const type of ["line", "bar", "area"]) {
    expect(
      slackBlocks([
        {
          type: "data_visualization",
          title: "Revenue",
          chart: {
            type,
            series: [{ name: "Sales", data: [{ label: "Mon", value: -2 }] }],
            axis_config: { categories: ["Mon"] },
          },
        },
      ])[0]?.kind
    ).toBe("chart");
  }
  expect(
    slackBlocks([
      {
        type: "data_visualization",
        title: "Mix",
        chart: { type: "pie", segments: [{ label: "Pro", value: 20 }] },
      },
    ])[0]?.kind
  ).toBe("chart");
});

test("preserves hidden task titles and rejects invalid chart numbers", () => {
  expect(
    slackBlocks([
      {
        type: "task_card",
        task_id: "one",
        title: "Hidden",
        status: "complete",
        hide_title: true,
      },
    ])[0]
  ).toMatchObject({ kind: "task", task: { hideTitle: true } });
  expect(
    slackBlocks([
      {
        type: "data_visualization",
        title: "Invalid",
        chart: {
          type: "pie",
          segments: [{ label: "Invalid", value: Number.POSITIVE_INFINITY }],
        },
      },
    ])[0]?.kind
  ).toBe("unknown");
});
test("keeps action-cell identity", () => {
  const [block] = slackBlocks([
    {
      type: "data_table",
      caption: "Actions",
      block_id: "table",
      rows: [
        [{ type: "raw_text", text: "Action" }],
        [
          {
            type: "action_cell",
            element: {
              type: "button",
              text: text("Approve"),
              action_id: "approve",
              value: "row-1",
            },
          },
        ],
      ],
    },
  ]);
  expect(block).toMatchObject({
    kind: "data_table",
    table: {
      rows: [
        [{ sort: "Action" }],
        [
          {
            control: {
              kind: "button",
              button: {
                action: {
                  blockId: "table",
                  actionId: "approve",
                  value: "row-1",
                },
              },
            },
          },
        ],
      ],
    },
  });
});

test("container children retain provider identity when another block is inserted", () => {
  const child = { type: "section", block_id: "stable", text: text("Content") };
  const decode = (child_blocks: unknown[]) =>
    slackBlocks([
      { type: "container", title: text("Review"), child_blocks },
    ])[0];
  const before = decode([child]);
  const after = decode([{ ...child, block_id: "new" }, child]);
  if (before?.kind !== "container" || after?.kind !== "container") {
    throw new Error("Expected containers");
  }
  expect(before.blocks[0]?.sourceId).toBe(after.blocks[1]?.sourceId);
});
