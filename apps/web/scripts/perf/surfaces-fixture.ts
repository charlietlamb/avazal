export const ALICE = "U0ALICE";
export const BOB = "U0BOB";
export const GENERAL = "C0GENERAL";
export const STATUSES = ["Backlog", "Doing", "Review", "Done"] as const;

export const words = (seed: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) =>
      ["credit", "invoice", "pilot", "ledger", "rollout", "seat", "usage"][
        (seed + index) % 7
      ]
  ).join(" ");

export const SCHEMA = [
  { id: "Col0", name: "Name", type: "text", is_primary_column: true },
  {
    id: "Col1",
    name: "Status",
    type: "select",
    options: {
      format: "single_select",
      choices: STATUSES.map((label, index) => ({
        value: `s${index}`,
        label,
        color: ["gray", "blue", "yellow", "green"][index],
      })),
    },
  },
  {
    id: "Col2",
    name: "Tags",
    type: "select",
    options: {
      format: "multi_select",
      choices: ["infra", "web", "billing"].map((label) => ({
        value: label,
        label,
      })),
    },
  },
  {
    id: "Col3",
    name: "Assignee",
    type: "todo_assignee",
    options: { format: "multi_entity" },
  },
  { id: "Col4", name: "Due", type: "todo_due_date" },
  { id: "Col5", name: "Done", type: "todo_completed" },
  { id: "Col6", name: "Estimate", type: "number" },
  { id: "Col7", name: "Priority", type: "todo_priority" },
  { id: "Col8", name: "Rating", type: "rating" },
  { id: "Col9", name: "Votes", type: "vote" },
  { id: "Col10", name: "Link", type: "link" },
  { id: "Col11", name: "Email", type: "email" },
  { id: "Col12", name: "Phone", type: "phone" },
  { id: "Col13", name: "Notes", type: "rich_text" },
  { id: "Col14", name: "Channel", type: "channel" },
  { id: "Col15", name: "Message", type: "message" },
  { id: "Col16", name: "Canvas", type: "canvas" },
  { id: "Col17", name: "File", type: "attachment" },
  { id: "Col18", name: "Reference", type: "reference" },
  { id: "Col19", name: "Started", type: "timestamp" },
  { id: "Col20", name: "Planned", type: "date" },
  { id: "Col21", name: "Created by", type: "created_by" },
  { id: "Col22", name: "Edited by", type: "last_edited_by" },
  { id: "Col23", name: "Created", type: "created_time" },
  { id: "Col24", name: "Edited", type: "last_edited_time" },
  { id: "Col25", name: "Formula", type: "formula" },
];

export const richText = (text: string) => [
  {
    type: "rich_text",
    elements: [
      { type: "rich_text_section", elements: [{ type: "text", text }] },
    ],
  },
];

const day = (index: number) =>
  `2026-${String((index % 12) + 1).padStart(2, "0")}-${String((index % 27) + 1).padStart(2, "0")}`;

export const itemFields = (index: number) => ({
  Col0: { text: `Task ${index}`, rich_text: richText(`Task ${index}`) },
  Col1: { select: [`s${index % STATUSES.length}`] },
  Col2: { select: index % 3 === 0 ? ["infra", "web"] : ["billing"] },
  Col3: { user: [index % 2 === 0 ? ALICE : BOB] },
  Col4: { date: [day(index)] },
  Col5: { checkbox: index % 5 === 0 },
  Col6: { number: [index % 40] },
  Col7: { number: [(index % 3) + 1] },
  Col8: { rating: [index % 6] },
  Col9: { value: index % 9 },
  Col10: { link: [{ original_url: `https://example.com/${index}` }] },
  Col11: { email: [`person${index}@example.com`] },
  Col12: { phone: ["+44 20 7946 0000"] },
  Col13: { rich_text: richText(words(index, 12)) },
  Col14: { channel: [GENERAL] },
  Col15: { message: [] },
  Col16: { canvas: [] },
  Col17: { attachment: [] },
  Col18: { reference: [] },
  Col19: { timestamp: [1_790_000_000 + index * 3600] },
  Col20: { date: [day(index + 3)] },
  Col21: { user: [ALICE] },
  Col22: { user: [BOB] },
  Col23: { timestamp: [1_790_000_000] },
  Col24: { timestamp: [1_790_100_000 + index] },
  Col25: { value: `=SUM(${index})` },
});
