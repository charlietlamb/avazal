import { expect, test } from "bun:test";
import { DAY } from "../fixture-topics";
import { makeHardSet } from "./hard-set";

const urlPattern = /https?:\/\//;
const set = makeHardSet();
const events = new Map(
  set.events.map((event) => [event.input.idempotencyKey, event])
);
const byId = new Map(set.workItems.map((item) => [item.id, item]));
const real = (category: string) =>
  set.workItems.filter((item) => !item.decoy && item.category === category);
const eventsOf = (id: string) =>
  (byId.get(id)?.events ?? [])
    .map((key) => events.get(key))
    .filter((event) => event !== undefined);
const threadOf = (id: string) =>
  eventsOf(id).filter(({ input }) => input.type.startsWith("slack."));
const find = (id: string, type: string) =>
  eventsOf(id).find(({ input }) => input.type === type);
const linksOf = (id: string) =>
  set.links.filter((link) => link.workItem === id);
const keyOf = (id: string) =>
  (byId.get(id)?.anchors.ticket ?? "").replace("linear:", "");
const numberOf = (id: string) =>
  (byId.get(id)?.anchors.pr ?? "").split("/").at(-1) ?? "";
const blob = ({
  input,
}: {
  input: { title: string; text?: string; url?: string; data?: unknown };
}) =>
  `${input.title} ${input.text ?? ""} ${input.url ?? ""} ${JSON.stringify(input.data)}`;
const hasIds = (id: string, text: string) =>
  urlPattern.test(text) || text.includes(keyOf(id));

test("caption items name the PR number only inside a file title and have a same-number decoy", () => {
  for (const item of real("caption-pr")) {
    const [root, ...replies] = threadOf(item.id);
    const number = numberOf(item.id);
    const files = (root?.input.data?.files ?? []) as { title: string }[];
    expect(files[0]?.title).toContain(number);
    expect(root?.input.text).not.toContain(number);
    for (const message of [root, ...replies]) {
      expect(hasIds(item.id, message?.input.text ?? "")).toBe(false);
    }
    expect(linksOf(item.id).map((link) => link.evidence)).toContain(
      "caption-number"
    );
    const decoy = set.workItems.find(
      (other) =>
        other.lookalikeOf === item.id && other.decoyKind === "pr-number"
    );
    const [decoyRepo, decoyNumber] = (decoy?.anchors.pr ?? "").split("/pull/");
    expect(decoyNumber).toBe(number);
    expect(decoyRepo).not.toBe((item.anchors.pr ?? "").split("/pull/")[0]);
    const gap =
      Date.parse(
        find(decoy?.id ?? "", "github.pull_request.opened")?.input.occurredAt ??
          ""
      ) -
      Date.parse(
        find(item.id, "github.pull_request.opened")?.input.occurredAt ?? ""
      );
    expect(Math.abs(gap)).toBeLessThan(3 * DAY);
  }
});

test("paraphrase items never name the ticket in the PR and have a similarly worded decoy ticket", () => {
  for (const item of real("paraphrase-ticket")) {
    const pr = find(item.id, "github.pull_request.opened");
    expect(blob(pr as never).toLowerCase()).not.toContain(
      keyOf(item.id).toLowerCase()
    );
    expect(blob(pr as never)).not.toContain("linear.app");
    expect(linksOf(item.id).map((link) => link.evidence)).toContain(
      "paraphrase"
    );
    const decoy = set.workItems.find(
      (other) =>
        other.lookalikeOf === item.id && other.decoyKind === "ticket-wording"
    );
    const title = (id: string) =>
      find(id, "linear.issue.created")?.input.title.split(" ").slice(0, 3);
    expect(title(decoy?.id ?? "")).toEqual(title(item.id));
    expect(keyOf(decoy?.id ?? "").split("-")[0]).not.toBe(
      keyOf(item.id).split("-")[0]
    );
  }
});

test("long threads span two to five days and later replies carry no identifiers", () => {
  for (const item of real("long-thread")) {
    const [root, ...replies] = threadOf(item.id);
    const times = threadOf(item.id).map(({ input }) =>
      Date.parse(input.occurredAt)
    );
    const span = Math.max(...times) - Math.min(...times);
    expect(span).toBeGreaterThanOrEqual(2 * DAY);
    expect(span).toBeLessThan(5.5 * DAY);
    expect(replies.length).toBeGreaterThanOrEqual(4);
    expect(
      replies.every(({ input }) => !hasIds(item.id, input.text ?? ""))
    ).toBe(true);
    expect(
      linksOf(item.id).filter((link) => link.evidence === "thread").length
    ).toBeGreaterThanOrEqual(2);
    expect(root?.input.data?.threadTs).toBeUndefined();
  }
  const texts = real("long-thread").flatMap(({ id }) =>
    threadOf(id).map(({ input }) => input.text ?? "")
  );
  expect(texts.some((text) => text.includes("add an option to"))).toBe(true);
  expect(texts).toContain("adding");
});

test("items without evidence have no identifier anywhere in the thread", () => {
  for (const item of real("no-evidence")) {
    const thread = threadOf(item.id);
    expect(
      thread.every((message) => !hasIds(item.id, message.input.text ?? ""))
    ).toBe(true);
    expect(
      thread.every(
        (message) => !(message.input.text ?? "").includes(numberOf(item.id))
      )
    ).toBe(true);
    expect(linksOf(item.id).map((link) => link.evidence)).toContain("none");
  }
});

test("hedged mentions quote a real identifier but never appear in any link", () => {
  const hedges = set.workItems.filter(
    (item) => item.decoyKind === "hedged-mention"
  );
  expect(hedges.length).toBeGreaterThan(20);
  for (const hedge of hedges) {
    const target = byId.get(hedge.lookalikeOf as string);
    const text = threadOf(hedge.id)[0]?.input.text ?? "";
    const quoted =
      target?.category === "explicit-url"
        ? `github.com/${(target.anchors.pr ?? "").replace("github:", "")}`
        : keyOf(target?.id ?? "");
    expect(text).toContain(quoted);
    expect(linksOf(hedge.id)).toEqual([]);
  }
});

test("agent sessions point at the PR through their payload or at the ticket through the title", () => {
  for (const item of real("agent-session")) {
    const session = find(item.id, "agent.session.completed");
    const [link] = linksOf(item.id).filter(
      (candidate) => candidate.from === session?.input.idempotencyKey
    );
    const data = session?.input.data ?? {};
    const headRef = find(item.id, "github.pull_request.opened")?.input.data
      ?.headRef;
    if (link?.evidence === "session-payload") {
      expect(
        data.prUrl === find(item.id, "github.pull_request.opened")?.input.url ||
          data.branch === headRef
      ).toBe(true);
    } else {
      expect(link?.evidence).toBe("key");
      expect(session?.input.title).toContain(keyOf(item.id));
    }
  }
});

test("explicit and closing-key items carry the identifier their evidence names", () => {
  for (const item of real("explicit-url")) {
    const prUrl = `https://github.com/${(item.anchors.pr ?? "").replace("github:", "")}`;
    expect(
      threadOf(item.id).some(({ input }) => input.text?.includes(prUrl))
    ).toBe(true);
    expect(find(item.id, "github.pull_request.opened")?.input.text).toContain(
      "https://linear.app/"
    );
  }
  for (const item of real("closing-key")) {
    const pr = find(item.id, "github.pull_request.opened");
    const key = keyOf(item.id);
    const evidence = linksOf(item.id).find(
      (link) => link.from === pr?.input.idempotencyKey
    )?.evidence;
    const where =
      evidence === "branch"
        ? String(pr?.input.data?.headRef).toLowerCase()
        : `${pr?.input.title} ${pr?.input.text}`;
    expect(where.toLowerCase()).toContain(key.toLowerCase());
  }
});

test("the showcase thread has a video caption, no URL, an unanswered follow-up and a same-number decoy", () => {
  const [root, ask, ack, followUp] = threadOf("hard-showcase");
  expect((root?.input.data?.files as { title: string }[])[0]?.title).toBe(
    "After (PR 6812)"
  );
  expect(
    threadOf("hard-showcase").every(
      ({ input }) => !urlPattern.test(input.text ?? "")
    )
  ).toBe(true);
  expect(ack?.input.text).toBe("adding");
  expect(followUp?.input.text).toContain("tax section");
  expect(
    Date.parse(followUp?.input.occurredAt ?? "") -
      Date.parse(root?.input.occurredAt ?? "")
  ).toBeGreaterThan(2 * DAY);
  expect(ask?.input.text).toContain("bypass tax");
  expect(threadOf("hard-showcase")).toHaveLength(4);
  expect(linksOf("hard-showcase").map((link) => link.evidence)).toEqual([
    "caption-number",
    "paraphrase",
    "thread",
    "thread",
    "thread",
  ]);
  expect(byId.get("hard-showcase-decoy-pr")?.anchors.pr).toBe(
    "github:northwind/web-app/pull/6812"
  );
  expect(find("hard-showcase", "linear.issue.updated")?.input.data?.state).toBe(
    "Done"
  );
});
