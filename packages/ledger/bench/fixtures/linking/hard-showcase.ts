import { orgId } from "../fixture-event";
import { DAY, MINUTE } from "../fixture-topics";
import { assemble, type Built, link } from "./hard-built";
import { mergePull, openPull, pullSubject } from "./hard-github";
import { issueSubject, writeIssue } from "./hard-linear";
import { linearOf, type Person, rosterOf, slackOf } from "./hard-roster";
import type { HardWorkItem } from "./hard-set";
import { postSlack, slackTs } from "./hard-slack";
import { HOT_ORG, worldOf } from "./hard-world";
import { writerFor } from "./hard-writer";
import { showcaseCopy as copy } from "./showcase-copy";

const ID = "hard-showcase";
const FIRST_DAY = Date.parse("2026-06-16T00:00:00.000Z");
const ROOT_SEQ = 990_000;

const at = (days: number, hour: number, minute: number) =>
  FIRST_DAY + days * DAY + (hour * 60 + minute) * MINUTE;

const descriptor = (
  id: string,
  decoy: boolean
): Omit<HardWorkItem, "anchors" | "events" | "subjects"> => ({
  id,
  decoy,
  orgId: orgId(HOT_ORG),
  split: "showcase",
  category: "caption-pr",
  ...(decoy ? { lookalikeOf: ID, decoyKind: "pr-number" as const } : {}),
});

export const buildShowcase = (): Built[] => {
  const world = worldOf(HOT_ORG);
  const [charlie, priya, , , noor, , jordan] = rosterOf(HOT_ORG);
  const write = writerFor(HOT_ORG, ID);
  const pull = { repo: world.repos[0] as string, number: copy.pr.number };
  const issue = {
    key: copy.ticket.key,
    team: "Billing",
    title: copy.ticket.title,
    workspace: world.owner,
  };
  const ticket = {
    issue,
    creator: linearOf(noor),
    assignee: linearOf(charlie),
  };
  const place = { team: world.slackTeam, channel: world.channels[0] };
  const rootTs = slackTs(at(0, 11, 32), ROOT_SEQ);
  const message = (index: number, time: number, person: Person, text: string) =>
    postSlack(write, place, {
      kind: index === 0 ? "thread-root" : `thread-reply-${index - 1}`,
      at: time,
      seq: ROOT_SEQ + index,
      author: slackOf(person),
      text,
      ...(index === 0 ? { files: [copy.video] } : { rootTs }),
    });
  const created = writeIssue(write, "ticket-created", "linear.issue.created", {
    ...ticket,
    at: at(-3, 9, 10),
    state: "Todo",
    actor: ticket.creator,
    text: copy.ticket.body,
  });
  const change = { pull, title: copy.pr.title, actor: charlie.github };
  const opened = openPull(write, {
    ...change,
    at: at(0, 10, 5),
    headRef: copy.pr.headRef,
    body: copy.pr.body,
  });
  const root = message(0, at(0, 11, 32), charlie, copy.root);
  const replies = [
    message(1, at(0, 13, 12), priya, copy.ask),
    message(2, at(0, 13, 40), charlie, copy.ack),
    message(3, at(2, 15, 2), priya, copy.followUp),
  ];
  const merged = mergePull(write, { ...change, at: at(2, 9, 20) });
  const done = writeIssue(write, "ticket-done", "linear.issue.updated", {
    ...ticket,
    at: at(2, 16, 45),
    state: "Done",
    actor: ticket.assignee,
  });
  const decoyPull = { repo: world.repos[2] as string, number: copy.pr.number };
  const decoyWrite = writerFor(HOT_ORG, `${ID}-decoy-pr`);
  const decoyChange = {
    pull: decoyPull,
    title: copy.decoy.title,
    actor: jordan.github,
  };
  const decoyEvents = [
    openPull(decoyWrite, {
      ...decoyChange,
      at: at(1, 14, 10),
      headRef: copy.decoy.headRef,
      body: copy.decoy.body,
    }),
    mergePull(decoyWrite, { ...decoyChange, at: at(3, 11, 45) }),
  ];
  const ticketSubject = issueSubject(issue.key);
  return [
    assemble(
      {
        ...descriptor(ID, false),
        anchors: {
          pr: pullSubject(pull),
          ticket: ticketSubject,
          thread: root.input.subject,
        },
      },
      [created, opened, root, ...replies, merged, done],
      [
        link(ID, root, pullSubject(pull), "caption-number"),
        link(ID, opened, ticketSubject, "paraphrase"),
        ...replies.map((reply) =>
          link(ID, reply, root.input.subject, "thread")
        ),
      ]
    ),
    assemble(
      {
        ...descriptor(`${ID}-decoy-pr`, true),
        anchors: { pr: pullSubject(decoyPull) },
      },
      decoyEvents,
      []
    ),
  ];
};
