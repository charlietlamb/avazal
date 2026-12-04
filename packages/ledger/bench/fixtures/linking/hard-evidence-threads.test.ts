import { expect, test } from "bun:test";
import { DAY } from "../fixture-topics";
import {
  byId,
  find,
  hasIds,
  keyOf,
  linksOf,
  numberOf,
  real,
  set,
  threadOf,
  urlPattern,
} from "./hard-view";

const textOf = ({ input }: { input: { text?: string } }) => input.text ?? "";
const evidenceOf = (id: string) => linksOf(id).map((link) => link.evidence);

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
    expect(replies.every((reply) => !hasIds(item.id, textOf(reply)))).toBe(
      true
    );
    expect(
      evidenceOf(item.id).filter((evidence) => evidence === "thread").length
    ).toBeGreaterThanOrEqual(2);
    expect(root?.input.data?.threadTs).toBeUndefined();
  }
  const texts = real("long-thread").flatMap(({ id }) =>
    threadOf(id).map(textOf)
  );
  expect(texts.some((text) => text.includes("add an option to"))).toBe(true);
  expect(texts).toContain("adding");
});

test("items without evidence have no identifier anywhere in the thread", () => {
  for (const item of real("no-evidence")) {
    const thread = threadOf(item.id);
    expect(thread.every((message) => !hasIds(item.id, textOf(message)))).toBe(
      true
    );
    expect(
      thread.every((message) => !textOf(message).includes(numberOf(item.id)))
    ).toBe(true);
    expect(evidenceOf(item.id)).toContain("none");
  }
});

test("hedged mentions quote a real identifier but never appear in any link", () => {
  const hedges = set.workItems.filter(
    (item) => item.decoyKind === "hedged-mention"
  );
  expect(hedges.length).toBeGreaterThan(20);
  for (const hedge of hedges) {
    const target = byId.get(hedge.lookalikeOf as string);
    const quoted =
      target?.category === "explicit-url"
        ? `github.com/${(target.anchors.pr ?? "").replace("github:", "")}`
        : keyOf(target?.id ?? "");
    expect(textOf(threadOf(hedge.id)[0] ?? { input: {} })).toContain(quoted);
    expect(linksOf(hedge.id)).toEqual([]);
  }
});

test("agent sessions point at the PR through their payload or at the ticket through the title", () => {
  for (const item of real("agent-session")) {
    const session = find(item.id, "agent.session.completed");
    const pr = find(item.id, "github.pull_request.opened");
    const link = linksOf(item.id).find(
      (candidate) => candidate.from === session?.input.idempotencyKey
    );
    const data = session?.input.data ?? {};
    if (link?.evidence === "session-payload") {
      expect(
        data.prUrl === pr?.input.url || data.branch === pr?.input.data?.headRef
      ).toBe(true);
    } else {
      expect(link?.evidence).toBe("key");
      expect(session?.input.title).toContain(keyOf(item.id));
    }
  }
});

test("the showcase thread has a video caption, no URL, an unanswered follow-up and a same-number decoy", () => {
  const thread = threadOf("hard-showcase");
  const [root, ask, ack, followUp] = thread;
  const files = root?.input.data?.files as { title: string }[];
  expect(files[0]?.title).toBe("After (PR 6812)");
  expect(thread.every((message) => !urlPattern.test(textOf(message)))).toBe(
    true
  );
  expect(thread).toHaveLength(4);
  expect(ask?.input.text).toContain("bypass tax");
  expect(ack?.input.text).toBe("adding");
  expect(followUp?.input.text).toContain("tax section");
  expect(
    Date.parse(followUp?.input.occurredAt ?? "") -
      Date.parse(root?.input.occurredAt ?? "")
  ).toBeGreaterThan(2 * DAY);
  expect(evidenceOf("hard-showcase")).toEqual([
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
