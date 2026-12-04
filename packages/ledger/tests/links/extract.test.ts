import { describe, expect, test } from "bun:test";
import { extract } from "../../src/links/extract/engine";
import { seedModel } from "../../src/links/model/seed-model";
import { eventId, linkEvent, seenAt } from "../support/link-events";

const PR = "github:acme/app/pull/7";
const TICKET = "linear:ENG-12";

const pr = (n: number, state = "open") =>
  linkEvent(n, {
    subject: PR,
    title: "Retry webhook deliveries",
    data: {
      repo: "acme/app",
      headRef: "retry-webhooks",
      mergeCommitSha: "abc1234",
      state,
    },
  });

const commit = (n: number, data: Record<string, string>, title = "wip") =>
  linkEvent(n, {
    subject: `github:acme/app/commit/c${n}`,
    title,
    data: { repo: "acme/app", ...data },
  });

const message = (n: number, text: string, threadTs?: string) =>
  linkEvent(n, {
    subject: `slack:C1/${n}.0`,
    title: text.slice(0, 40),
    text,
    data: {
      channel: "C1",
      ts: `${n}.0`,
      ...(threadTs ? { threadTs } : {}),
    },
  });

const seen = seenAt({ [PR]: 1, [TICKET]: 1, "linear:ENG-13": 1 });
const pairs = (rows: readonly { rel: string; to: string }[]) =>
  rows.map((row) => `${row.rel}>${row.to}`);

describe("extract", () => {
  test("a merge commit joins its PR on a unique owner-set key and is trusted", () => {
    const merged = commit(5, { sha: "abc1234" });
    const result = extract(seedModel, merged, seen, [pr(1, "merged")]);
    expect(result.links.map((link) => [link.from, link.rel, link.to])).toEqual([
      [eventId(5), "child_of", PR],
    ]);
    expect(result.links[0]?.evidence.map((item) => item.provenance)).toEqual([
      {
        producer: "github",
        field: "data.sha",
        author: "owner",
        signed: true,
        owns: true,
      },
      {
        producer: "github",
        field: "data.mergeCommitSha",
        author: "owner",
        signed: true,
        owns: true,
      },
    ]);
  });

  test("a branch-name join is a repo-scoped candidate only while the PR is open", () => {
    const onBranch = commit(5, { branch: "retry-webhooks" });
    const open = extract(seedModel, onBranch, seen, [pr(1)]);
    expect(open.links).toEqual([]);
    expect(open.candidates.map((row) => [row.rule.method, row.to])).toEqual([
      ["branch", PR],
    ]);
    expect(
      extract(seedModel, onBranch, seen, [pr(1, "merged")]).candidates
    ).toEqual([]);
    const otherRepo = commit(5, { branch: "retry-webhooks", repo: "acme/web" });
    expect(extract(seedModel, otherRepo, seen, [pr(1)]).candidates).toEqual([]);
  });

  test("a sha claimed by two owners is a conflict, not a link", () => {
    const twin = linkEvent(2, {
      subject: "github:acme/app/pull/8",
      data: { repo: "acme/app", mergeCommitSha: "abc1234" },
    });
    const result = extract(seedModel, commit(5, { sha: "abc1234" }), seen, [
      pr(1),
      twin,
    ]);
    expect(result.links).toEqual([]);
    expect(result.conflicts).toEqual([`merge-sha:${eventId(5)}`]);
  });

  test("bare numbers resolve in the event's repo, only to subjects seen by then", () => {
    const early = commit(5, {}, "follow-up for #7");
    expect(pairs(extract(seedModel, early, seen, []).links)).toEqual([
      `mentions>${PR}`,
    ]);
    const unseen = commit(5, {}, "see #9");
    expect(extract(seedModel, unseen, seen, []).links).toEqual([]);
    const future = seenAt({ [PR]: 50 });
    expect(extract(seedModel, early, future, []).links).toEqual([]);
  });

  test("a multi-key message mentions every key and names many", () => {
    const result = extract(
      seedModel,
      message(5, "Fixes ENG-12 and ENG-13"),
      seen,
      []
    );
    expect(result.names).toBe("many");
    expect(pairs(result.links).toSorted()).toEqual([
      "mentions>linear:ENG-12",
      "mentions>linear:ENG-13",
    ]);
    expect(result.links[0]?.evidence[0]).toMatchObject({
      path: "title",
      pattern: "key",
      cue: "closing",
      span: { start: 6, end: 12 },
    });
  });

  test("an against cue records only a context mention", () => {
    const result = extract(
      seedModel,
      message(5, "unrelated to ENG-12"),
      seen,
      []
    );
    expect(result.links.map((link) => [link.rule.method, link.rel])).toEqual([
      ["against", "mentions"],
    ]);
  });

  test("an off-topic reply in a linked thread joins the thread and nothing else", () => {
    const root = message(
      3,
      `Shipping ${PR.replace("github:", "https://github.com/")}`
    );
    const reply = message(6, "The kettle in the break room is back", "3.0");
    const result = extract(seedModel, reply, seen, [pr(1), root]);
    expect(result.links.map((link) => [link.from, link.rel, link.to])).toEqual([
      [eventId(6), "replies_to", root.subject],
    ]);
    expect(result.candidates.filter((row) => row.to === PR)).toEqual([]);
    expect(result.names).toBe("none");
    expect(result.ownerLinked).toBe(false);
  });

  test("owner-authored fields are never scanned for references", () => {
    const own = linkEvent(5, {
      subject: "github:acme/app/pull/9",
      data: { repo: "acme/app", headRef: "ENG-12-fix" },
    });
    expect(extract(seedModel, own, seen, []).links).toEqual([]);
  });
});
