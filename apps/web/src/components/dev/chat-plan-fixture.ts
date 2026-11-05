const rich = (text: string) => ({
  type: "rich_text",
  elements: [{ type: "rich_text_section", elements: [{ type: "text", text }] }],
});

export const AGENT_PLAN_FIXTURE = {
  type: "plan",
  title: "Files: edited 2",
  tasks: [
    {
      task_id: "read",
      title: "Read ~/repos/project/apps/server/src/routes/index.ts",
      status: "complete",
    },
    {
      task_id: "command",
      title: "$ cd ~/repos/project && inspect dependencies…",
      status: "complete",
      details: rich(
        `cd ~/repos/project\ncat ${"packages/dependency/".repeat(30)}index.ts`
      ),
      output: rich("Two files checked\nNo changes needed."),
    },
    { task_id: "done", title: "Files: edited 2", status: "complete" },
  ],
};

export const LONG_PLAN_TITLE =
  "what did the -1182.25 payment for customer 138c3392-0425-4130-aec9-81262fa21091 come from. does that mean they got refunded?";

export const LONG_TITLE_PLAN_FIXTURE = {
  type: "plan",
  title: LONG_PLAN_TITLE,
  tasks: [
    "customer",
    "invoices",
    "events",
    "portal",
    "balance",
    "sync",
    "answer",
  ].map((task_id) => ({
    task_id,
    title: `Check ${task_id}`,
    status: "complete",
  })),
};
