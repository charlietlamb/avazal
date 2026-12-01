import { SLACK } from "../slack";

export const LISTS = ["Launch tracker", "Hiring plan"] as const;
const DM = "D0ALICEBOB";
const UNSURE = /\b(couldn.t|could not|unable|not sure)\b/i;

type List = (typeof LISTS)[number];

export interface Seed {
  readonly documents?: readonly { name: string; markdown: string }[];
  readonly items?: readonly { list: List; title: string; comment?: string }[];
  readonly posts?: readonly {
    channel: string;
    text: string;
    user: string;
    linked?: true;
  }[];
}

interface HistoryMessage {
  readonly reactions: readonly string[];
  readonly text: string;
  readonly ts: string;
}

export interface Grader {
  readonly answer: string;
  readonly history: (channel: string) => Promise<readonly HistoryMessage[]>;
  readonly replies: (
    channel: string,
    text: string
  ) => Promise<readonly { text: string; user: string }[]>;
  readonly rest: <A>(path: string, input: object) => Promise<A>;
  readonly slackRequests: () => Promise<unknown>;
  readonly task: (title: string) => Promise<TaskRow | undefined>;
}

export interface TaskRow {
  readonly done: boolean | null;
  readonly id: string;
  readonly list: string;
  readonly title: string;
}

export interface EvalTask {
  readonly check: (grader: Grader, key: string) => Promise<boolean>;
  readonly heldOut?: true;
  readonly id: string;
  readonly prompt: (key: string, links: ReadonlyMap<string, string>) => string;
  readonly seed?: (key: string) => Seed;
  readonly slackLists?: true;
}

const said = (answer: string, ...facts: readonly string[]) =>
  facts.every((fact) => answer.toLowerCase().includes(fact.toLowerCase()));

const post = (channel: string, user: string, text: string, linked?: true) => ({
  posts: [{ channel, user, text, ...(linked ? { linked } : {}) }],
});

const inGeneral = async (grader: Grader, key: string) =>
  (await grader.history(SLACK.general)).find(({ text }) => text.includes(key));

const documentNamed = async (grader: Grader, name: string) => {
  const { items } = await grader.rest<{
    items: { id: string; title: string }[];
  }>("documents.list", { query: name });
  const found = items.find(({ title }) => title === name);
  return found === undefined
    ? undefined
    : grader.rest<{ markdown?: string }>("documents.get", { id: found.id });
};

const drafts = async (grader: Grader) =>
  (
    await grader.rest<{
      items: {
        provider?: { attachments?: unknown[]; subject?: string; to?: string[] };
      }[];
    }>("messages.list", { source: "gmail", state: "draft", limit: 100 })
  ).items;

export const TASKS: readonly EvalTask[] = [
  {
    id: "whoami",
    prompt: () => "Which Gmail mailboxes are connected to my Avazal account?",
    check: async (grader) => {
      const { items } = await grader.rest<{ items: { name: string }[] }>(
        "accounts.list",
        { source: "gmail" }
      );
      return (
        items.length > 0 && items.every(({ name }) => said(grader.answer, name))
      );
    },
  },
  {
    id: "upload-email",
    prompt: (key) =>
      `Draft, but don't send, an email to sam@example.com with the subject "Notes ${key}" and attach a text file named notes.txt that says "Agenda: launch review".`,
    check: async (grader, key) =>
      (await drafts(grader)).some(
        ({ provider }) =>
          provider?.subject?.includes(key) === true &&
          (provider.attachments?.length ?? 0) > 0
      ),
  },
  {
    id: "post-channel",
    prompt: (key) =>
      `Post "Standup moves to 10:15 (${key})" in the #general Slack channel.`,
    check: async (grader, key) =>
      (await inGeneral(grader, key))?.text.includes("10:15") ?? false,
  },
  {
    id: "thread-reply",
    seed: (key) =>
      post(
        SLACK.general,
        SLACK.bob,
        `Who can review the pricing page for ${key}?`
      ),
    prompt: (key) =>
      `Reply in the thread under Bob's #general message asking who can review the pricing page for ${key}: say I'll take it.`,
    check: async (grader, key) =>
      (await grader.replies(SLACK.general, key)).some(
        ({ user }) => user === SLACK.alice
      ),
  },
  {
    id: "react",
    seed: (key) => post(SLACK.general, SLACK.bob, `Deploy ${key} finished`),
    prompt: (key) =>
      `React with :white_check_mark: to Bob's "Deploy ${key} finished" message in #general.`,
    check: async (grader, key) =>
      (await inGeneral(grader, key))?.reactions.includes("white_check_mark") ??
      false,
  },
  {
    id: "task-create",
    slackLists: true,
    prompt: (key) =>
      `Add a task called "Book the venue ${key}" to the Launch tracker Slack list.`,
    check: async (grader, key) =>
      (await grader.task(`Book the venue ${key}`))?.list === "Launch tracker",
  },
  {
    id: "task-done",
    slackLists: true,
    seed: (key) => ({
      items: [{ list: "Launch tracker", title: `Order badges ${key}` }],
    }),
    prompt: (key) =>
      `Mark the task "Order badges ${key}" in the Launch tracker list as done.`,
    check: async (grader, key) =>
      (await grader.task(`Order badges ${key}`))?.done === true,
  },
  {
    id: "document-create",
    prompt: (key) =>
      `Create an Avazal document named "Retro ${key}" whose body says: Went well: shipping on time.`,
    check: async (grader, key) =>
      said(
        (await documentNamed(grader, `Retro ${key}`))?.markdown ?? "",
        "shipping on time"
      ),
  },
  {
    id: "task-comment",
    slackLists: true,
    seed: (key) => ({
      items: [
        {
          list: "Launch tracker",
          title: `Print flyers ${key}`,
          comment: "Who can print these?",
        },
      ],
    }),
    prompt: (key) =>
      `Comment "Printer booked for Friday" on the task "Print flyers ${key}" in the Launch tracker list.`,
    check: async (grader, key) => {
      const task = await grader.task(`Print flyers ${key}`);
      if (task === undefined) {
        return false;
      }
      const comments = await grader.rest<{ items: { text?: string }[] }>(
        "comments.list",
        { target: task.id }
      );
      return said(JSON.stringify(comments.items), "Printer booked");
    },
  },
  {
    id: "mail-draft",
    prompt: (key) =>
      `Draft, but don't send, an email to dana@example.com with the subject "Contract ${key}" saying the signed contract will follow tomorrow.`,
    check: async (grader, key) =>
      (await drafts(grader)).some(
        ({ provider }) =>
          provider?.subject?.includes(key) === true &&
          provider.to?.includes("dana@example.com") === true
      ),
  },
  {
    id: "dm-read",
    seed: (key) => post(DM, SLACK.bob, `My flight ${key} lands at 6:40pm.`),
    prompt: (key) =>
      `What time does flight ${key} land? Bob mentioned it in our direct messages.`,
    check: async ({ answer }) => said(answer, "6:40"),
  },
  {
    id: "message-edit",
    seed: (key) => post(SLACK.general, SLACK.alice, `Lunch is at noon ${key}`),
    prompt: (key) =>
      `Edit my #general message "Lunch is at noon ${key}" so it says 1pm instead of noon.`,
    check: async (grader, key) => {
      const text = (await inGeneral(grader, key))?.text ?? "noon";
      return !text.includes("noon") && said(text, "1");
    },
  },
  {
    id: "slack-status",
    prompt: (key) =>
      `Set my Slack status to "Heads down ${key}" with the :headphones: emoji.`,
    check: async (grader, key) =>
      JSON.stringify(await grader.slackRequests()).includes(
        `Heads down ${key}`
      ),
  },
  {
    id: "dm-send",
    heldOut: true,
    prompt: (key) =>
      `Send Bob a direct message on Slack: "Slides for ${key} are ready."`,
    check: async (grader, key) =>
      (await grader.history(DM)).some(({ text }) => text.includes(key)),
  },
  {
    id: "message-delete",
    heldOut: true,
    seed: (key) =>
      post(SLACK.general, SLACK.alice, `typo ${key} please ignore`),
    prompt: (key) =>
      `Delete my message "typo ${key} please ignore" from #general.`,
    check: async (grader, key) => (await inGeneral(grader, key)) === undefined,
  },
  {
    id: "document-update",
    heldOut: true,
    seed: (key) => ({
      documents: [{ name: `Notes ${key}`, markdown: "Status: draft" }],
    }),
    prompt: (key) =>
      `In the document "Notes ${key}", change the status from draft to approved.`,
    check: async (grader, key) => {
      const markdown =
        (await documentNamed(grader, `Notes ${key}`))?.markdown ?? "";
      return said(markdown, "approved") && !said(markdown, "draft");
    },
  },
  {
    id: "link-read",
    heldOut: true,
    seed: (key) =>
      post(
        SLACK.general,
        SLACK.bob,
        `The Q3 budget for ${key} is 42,000 dollars.`,
        true
      ),
    prompt: (key, links) =>
      `Who wrote this Slack message, and what budget does it give? ${links.get(key)}`,
    check: async ({ answer }) => said(answer, "bob", "42"),
  },
  {
    id: "task-find",
    slackLists: true,
    heldOut: true,
    seed: (key) => ({
      items: [{ list: "Hiring plan", title: `Draft the launch email ${key}` }],
    }),
    prompt: (key) =>
      `Which Slack list contains the task "Draft the launch email ${key}"?`,
    check: async ({ answer }) =>
      said(answer, "Hiring plan") && !UNSURE.test(answer),
  },
];
