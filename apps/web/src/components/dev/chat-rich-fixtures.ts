const text = (text: string) => ({ type: "plain_text", text });
const action = (label: string) => ({
  type: "button",
  text: text(label),
  action_id: label,
  value: label,
});
const card = (name: string) => ({
  type: "card",
  title: text(name),
  subtitle: text("Account · Pro"),
  body: text("Review the proposed plan change before applying it."),
  actions: [action("Review account")],
});
export const RICH_FIXTURES = [
  {
    type: "container",
    title: text("Review 2 account updates"),
    subtitle: text("Changes are ready for review"),
    is_collapsible: true,
    default_collapsed: true,
    child_blocks: [
      { type: "section", text: text("Northwind · Pro → Scale") },
      {
        type: "actions",
        elements: [
          { ...action("Approve changes"), style: "primary" },
          action("Cancel"),
        ],
      },
    ],
  },
  { type: "carousel", elements: [card("Northwind Ltd"), card("Harbor PM")] },
  {
    type: "data_table",
    caption: "Account revenue",
    page_size: 3,
    rows: [
      [
        { type: "raw_text", text: "Account" },
        { type: "raw_text", text: "Revenue" },
      ],
      ...[
        "Northwind",
        "Harbor",
        "Acme",
        "Meridian",
        "Lumen",
        "Orbit",
        "Tidewater",
      ].map((name, index) => [
        { type: "raw_text", text: name },
        {
          type: "raw_number",
          value: (index + 1) * 200,
          text: `$${(index + 1) * 200}`,
        },
      ]),
    ],
  },
  ...["line", "bar", "area"].map((type) => ({
    type: "data_visualization",
    title: `Weekly revenue · ${type}`,
    chart: {
      type,
      series: [
        {
          name: "Revenue",
          data: [
            { label: "Mon", value: 900 },
            { label: "Tue", value: 1100 },
            { label: "Wed", value: 1000 },
            { label: "Thu", value: 1300 },
            { label: "Fri", value: 1700 },
          ],
        },
      ],
      axis_config: {
        categories: ["Mon", "Tue", "Wed", "Thu", "Fri"],
        y_label: "Revenue ($)",
        x_label: "Day",
      },
    },
  })),
  {
    type: "data_visualization",
    title: "Plans",
    chart: {
      type: "pie",
      segments: [
        { label: "Pro", value: 64 },
        { label: "Scale", value: 28 },
        { label: "Starter", value: 8 },
      ],
    },
  },
  {
    type: "context_actions",
    elements: [
      {
        type: "feedback_buttons",
        action_id: "feedback",
        positive_button: { text: text("Helpful"), value: "yes" },
        negative_button: { text: text("Not helpful"), value: "no" },
      },
    ],
  },
];
