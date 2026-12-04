import { orgId } from "../fixture-event";
import { DAY, MINUTE } from "../fixture-topics";
import { assemble, type Built, link } from "./hard-built";
import { mergePull, openPull, pullSubject } from "./hard-github";
import { type Issue, issueSubject, writeIssue } from "./hard-linear";
import { linearOf, rosterOf, slackOf } from "./hard-roster";
import { type HardWorkItem } from "./hard-set";
import { postSlack, slackTs, type SlackFile } from "./hard-slack";
import { HOT_ORG, worldOf } from "./hard-world";
import { writerFor } from "./hard-writer";

const ID = "hard-showcase";
const FIRST_DAY = Date.parse("2026-06-16T00:00:00.000Z");
const ROOT_SEQ = 990_000;

const at = (days: number, hour: number, minute: number) =>
  FIRST_DAY + days * DAY + (hour * 60 + minute) * MINUTE;

export const buildShowcase = (): Built[] => {
  const world = worldOf(HOT_ORG);
  const [charlie, priya, , , noor, , jordan] = rosterOf(HOT_ORG) as [
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
    ReturnType<typeof rosterOf>[number],
  ];
  const write = writerFor(HOT_ORG, ID);
  const pull = { repo: world.repos[0] as string, number: 6812 };
  const prSubject = pullSubject(pull);
  const issue: Issue = {
    key: "BIL-318",
    team: "Billing",
    title: "Let finance skip tax on an invoice",
    workspace: world.owner,
  };
  const ticketBase = {
    issue,
    creator: linearOf(noor),
    assignee: linearOf(charlie),
  };
  const created = writeIssue(write, "ticket-created", "linear.issue.created", {
    ...ticketBase,
    at: at(-3, 9, 10),
    state: "Todo",
    actor: linearOf(noor),
    text: "Finance needs to issue an invoice with no tax line for customers who are exempt. Today the only way is to edit the draft by hand.",
  });
  const title = "Add tax exemption switch to invoice finalization";
  const opened = openPull(write, {
    pull,
    title,
    at: at(0, 10, 5),
    actor: charlie.github,
    headRef: "charlie/invoice-tax-exemption",
    body: "Adds an exemption switch to the finalize step so the invoice is generated without a tax line. The switch is off by default and the tax region comes from the customer's saved address.",
  });
  const place = { team: world.slackTeam, channel: world.channels[0] };
  const video: SlackFile = {
    name: "Screen Recording 2026-06-16 at 11.31.40.mov",
    title: "After (PR 6812)",
    mimetype: "video/quicktime",
  };
  const rootAt = at(0, 11, 32);
  const rootTs = slackTs(rootAt, ROOT_SEQ);
  const thread = (
    kind: string,
    time: number,
    seq: number,
    author: ReturnType<typeof slackOf>,
    text: string
  ) =>
    postSlack(write, place, {
      kind,
      at: time,
      seq,
      author,
      text,
      ...(seq === ROOT_SEQ ? { files: [video] } : { rootTs }),
    });
  const root = thread(
    "thread-root",
    rootAt,
    ROOT_SEQ,
    slackOf(charlie),
    "Reworked how an invoice gets finalized. Walkthrough attached, would love eyes on it before I merge."
  );
  const ask = thread(
    "thread-reply-0",
    at(0, 13, 12),
    ROOT_SEQ + 1,
    slackOf(priya),
    "This works for me. Can we add a way to bypass tax for an invoice? Finance keeps asking for it."
  );
  const ack = thread(
    "thread-reply-1",
    at(0, 13, 40),
    ROOT_SEQ + 2,
    slackOf(charlie),
    "adding"
  );
  const followUp = thread(
    "thread-reply-2",
    at(2, 15, 2),
    ROOT_SEQ + 3,
    slackOf(priya),
    "Can we move the setting into a tax section on the previous page and prefill it with the customer's address?"
  );
  const merged = mergePull(write, {
    pull,
    title,
    at: at(2, 9, 20),
    actor: charlie.github,
  });
  const done = writeIssue(write, "ticket-done", "linear.issue.updated", {
    ...ticketBase,
    at: at(2, 16, 45),
    state: "Done",
    actor: linearOf(charlie),
  });
  const decoyPull = { repo: world.repos[2] as string, number: 6812 };
  const decoyWrite = writerFor(HOT_ORG, `${ID}-decoy-pr`);
  const decoyTitle = "Tighten spacing in the settings sidebar";
  const decoyOpened = openPull(decoyWrite, {
    pull: decoyPull,
    title: decoyTitle,
    at: at(1, 14, 10),
    actor: jordan.github,
    headRef: "jordan/sidebar-spacing",
    body: "Tightens the sidebar rows and aligns the section headers. No behavior change.",
  });
  const decoyMerged = mergePull(decoyWrite, {
    pull: decoyPull,
    title: decoyTitle,
    at: at(3, 11, 45),
    actor: jordan.github,
  });
  const base: Omit<HardWorkItem, "anchors" | "decoy" | "events" | "id" | "subjects"> = {
    orgId: orgId(HOT_ORG),
    split: "showcase",
    category: "caption-pr",
  };
  return [
    assemble(
      {
        ...base,
        id: ID,
        decoy: false,
        anchors: {
          pr: prSubject,
          ticket: issueSubject(issue.key),
          thread: root.input.subject,
        },
      },
      [created, opened, root, ask, ack, followUp, merged, done],
      [
        link(ID, root, prSubject, "caption-number"),
        link(ID, opened, issueSubject(issue.key), "paraphrase"),
        link(ID, ask, root.input.subject, "thread"),
        link(ID, ack, root.input.subject, "thread"),
        link(ID, followUp, root.input.subject, "thread"),
      ]
    ),
    assemble(
      {
        ...base,
        id: `${ID}-decoy-pr`,
        decoy: true,
        lookalikeOf: ID,
        decoyKind: "pr-number",
        anchors: { pr: pullSubject(decoyPull) },
      },
      [decoyOpened, decoyMerged],
      []
    ),
  ];
};
