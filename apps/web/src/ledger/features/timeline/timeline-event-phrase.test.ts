import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";

const event = (type: string, data: Record<string, unknown> = {}) =>
  ({ type, title: "Invoice VAT", data, refs: [] }) as unknown as EventView;

test("an assignment names who the ticket went to", () => {
  expect(
    eventPhrase(event("linear.issue.assigned", { assignee: "Ada" }))
  ).toEqual([
    { text: "assigned it to", tone: "muted" },
    { text: "Ada", tone: "ink" },
  ]);
});

test("an assignment with no assignee reads as unassigned", () => {
  expect(eventPhrase(event("linear.issue.assigned"))).toEqual([
    { text: "unassigned it", tone: "muted" },
  ]);
});

test("assigning the ticket to yourself reads as taking it", () => {
  const own = {
    ...event("linear.issue.assigned", {
      assignee: "Ada Lovelace",
      actorName: "Ada Lovelace",
    }),
    actor: "linear:user:ada",
  } as EventView;
  expect(eventPhrase(own)).toEqual([{ text: "took it", tone: "muted" }]);
});

const texts = (type: string, data: Record<string, unknown> = {}) =>
  eventPhrase(event(type, data)).map(({ text }) => text);

test("an opened pull request says it is a pull request", () => {
  expect(texts("github.pull_request.opened", { number: 1473 })).toEqual([
    "opened pull request",
    "#1473",
  ]);
});

test("a merge names the base and the merge commit", () => {
  expect(
    texts("github.pull_request.merged", {
      number: 1473,
      base: "main",
      mergeCommitSha: "8f675d1a2b3c",
    })
  ).toEqual(["merged", "#1473", "into", "main", "as", "8f675d1"]);
});

test("an email names its subject", () => {
  expect(texts("gmail.message.received")).toEqual([
    "emailed about",
    "Invoice VAT",
  ]);
  expect(texts("gmail.message.sent")).toEqual(["replied about", "Invoice VAT"]);
});

test("every kind the sources emit has its own wording", () => {
  const kinds = [
    "github.pull_request.ready",
    "github.pull_request.review_requested",
    "github.pull_request.review_request_removed",
    "github.issue.reopened",
    "github.issue.labeled",
    "github.issue.assigned",
    "github.deployment.success",
    "github.deployment.failure",
    "github.deployment.created",
    "github.check_suite.completed",
    "slack.message.edited",
    "slack.message.deleted",
    "slack.channel.renamed",
    "slack.channel.archived",
    "slack.channel.unarchived",
    "slack.deployment.started",
    "slack.deployment.succeeded",
    "slack.deployment.failed",
    "linear.project.created",
    "linear.project.status_changed",
    "linear.cycle.created",
    "linear.cycle.completed",
  ];
  for (const kind of kinds) {
    expect([kind, texts(kind)]).not.toEqual([kind, ["Invoice VAT"]]);
  }
});

test("a deploy names the commit and the environment", () => {
  expect(
    texts("github.deployment.failure", {
      sha: "a3f9c21d4e8b",
      environment: "production",
    })
  ).toEqual(["failed to deploy", "a3f9c21", "to", "production"]);
});

test("checks read as passed or failed on the commit", () => {
  expect(
    texts("github.check_suite.completed", {
      sha: "a3f9c21d4e8b",
      conclusion: "failure",
    })
  ).toEqual(["checks failed on", "a3f9c21"]);
});

test("missing fields drop out instead of printing undefined", () => {
  expect(texts("github.pull_request.merged")).toEqual(["merged"]);
  expect(texts("vercel.deployment.succeeded")).toEqual(["deployed"]);
  expect(texts("github.deployment.success")).toEqual(["deployed"]);
});

test("a thread reply reads as a reply", () => {
  expect(
    eventPhrase(
      event("slack.message.posted", { parent: "1.0", channelName: "eng" })
    )
  ).toEqual([
    { text: "replied in", tone: "muted" },
    { text: "# eng", tone: "ink" },
  ]);
});
