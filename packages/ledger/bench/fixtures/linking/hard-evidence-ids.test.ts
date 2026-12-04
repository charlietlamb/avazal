import { expect, test } from "bun:test";
import { DAY } from "../fixture-topics";
import {
  blob,
  find,
  hasIds,
  keyOf,
  linksOf,
  numberOf,
  real,
  set,
  threadOf,
} from "./hard-view";

const opened = "github.pull_request.opened";
const evidenceOf = (id: string) => linksOf(id).map((link) => link.evidence);
const lookalike = (id: string, kind: string) =>
  set.workItems.find(
    (other) => other.lookalikeOf === id && other.decoyKind === kind
  );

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
    expect(evidenceOf(item.id)).toContain("caption-number");
    const decoy = lookalike(item.id, "pr-number");
    const [decoyRepo, decoyNumber] = (decoy?.anchors.pr ?? "").split("/pull/");
    expect(decoyNumber).toBe(number);
    expect(decoyRepo).not.toBe((item.anchors.pr ?? "").split("/pull/")[0]);
    const opens = (id: string) =>
      Date.parse(find(id, opened)?.input.occurredAt ?? "");
    expect(Math.abs(opens(decoy?.id ?? "") - opens(item.id))).toBeLessThan(
      3 * DAY
    );
  }
});

test("paraphrase items never name the ticket in the PR and have a similarly worded decoy ticket", () => {
  for (const item of real("paraphrase-ticket")) {
    const pr = blob(find(item.id, opened));
    expect(pr.toLowerCase()).not.toContain(keyOf(item.id).toLowerCase());
    expect(pr).not.toContain("linear.app");
    expect(evidenceOf(item.id)).toContain("paraphrase");
    const decoy = lookalike(item.id, "ticket-wording");
    const title = (id: string) =>
      find(id, "linear.issue.created")?.input.title.split(" ").slice(0, 3);
    expect(title(decoy?.id ?? "")).toEqual(title(item.id));
    expect(keyOf(decoy?.id ?? "").split("-")[0]).not.toBe(
      keyOf(item.id).split("-")[0]
    );
  }
});

test("explicit-url items carry both URLs and closing-key items carry the key their evidence names", () => {
  for (const item of real("explicit-url")) {
    const prUrl = `https://github.com/${(item.anchors.pr ?? "").replace("github:", "")}`;
    expect(
      threadOf(item.id).some(({ input }) => input.text?.includes(prUrl))
    ).toBe(true);
    expect(find(item.id, opened)?.input.text).toContain("https://linear.app/");
  }
  for (const item of real("closing-key")) {
    const pr = find(item.id, opened);
    const evidence = linksOf(item.id).find(
      (link) => link.from === pr?.input.idempotencyKey
    )?.evidence;
    const where =
      evidence === "branch"
        ? String(pr?.input.data?.headRef)
        : `${pr?.input.title} ${pr?.input.text}`;
    expect(where.toLowerCase()).toContain(keyOf(item.id).toLowerCase());
  }
});
