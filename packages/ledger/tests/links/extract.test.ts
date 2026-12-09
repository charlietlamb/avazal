import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { assertionOf } from "../../src/links/extract/assertion";
import { extract } from "../../src/links/extract/engine";
import { currentVersions } from "../../src/links/extract/link-event";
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
  test("only a human addressing someone about one explicit work request earns a work attachment", () => {
    const text = "Could you review <https://github.com/acme/app/pull/7>";
    const extractRequest = (body: string, actor = "slack:user:T1:UMAYA") =>
      extract(
        seedModel,
        linkEvent(8, {
          subject: "slack:C1/8.0",
          type: "slack.message.posted",
          text: body,
          actor,
          data: { teamId: "T1", mentions: ["UDAN"] },
        }),
        { ...seen, linearWorkspace: () => "acme" },
        []
      ).links.map(({ rule }) => rule.method);
    expect(extractRequest(text)).toEqual(["work-request"]);
    expect(
      extractRequest("Please close https://linear.app/acme/issue/ENG-12")
    ).toEqual(["work-request"]);
    expect(
      extractRequest("Please close https://linear.app/foreign/issue/ENG-12")
    ).toEqual(["reference"]);
    expect(
      extractRequest(
        "Please close ENG-12 (https://linear.app/foreign/issue/ENG-12)"
      )
    ).toEqual(["reference"]);
    expect(
      extractRequest(
        "Please close ENG-12 (https://linear.app/acme/issue/ENG-12)"
      )
    ).toEqual(["work-request"]);
    expect(extractRequest(`${text} and ZZZ-404`)).toEqual(["reference"]);
    expect(
      extractRequest(`${text} and https://github.com/unseen/repo/pull/5`)
    ).toEqual(["reference"]);
    expect(extractRequest(`${text} and PR #42`)).toEqual(["reference"]);
    expect(extractRequest(text, "slack:user:T1:UDAN")).toEqual(["reference"]);
    expect(extractRequest(text, "slack:bot:T1:B1")).toEqual(["reference"]);
    expect(extractRequest(`${text} and ENG-12`)).toEqual([
      "reference",
      "reference",
    ]);
    expect(
      extractRequest("For reference https://github.com/acme/app/pull/7")
    ).toEqual(["reference"]);
  });

  test("labelled Slack links and Linear URL slugs name only their destination", () => {
    const linear = "https://linear.app/acme/issue/ENG-12";
    const github = "https://github.com/acme/app/pull/7";
    for (const [citation, target] of [
      [`<${github}|See ENG-13>`, PR],
      [`${linear}/follow-up-for-ENG-13`, TICKET],
      [`<${linear}/follow-up-for-ENG-13|ENG-13>`, TICKET],
    ] as const) {
      const requested = (suffix: string) =>
        extract(
          seedModel,
          linkEvent(8, {
            subject: "slack:C1/8.0",
            type: "slack.message.posted",
            text: `Could you review ${citation}${suffix}`,
            actor: "slack:user:T1:UMAYA",
            data: { teamId: "T1", mentions: ["UDAN"] },
          }),
          { ...seen, linearWorkspace: () => "acme" },
          []
        ).links.map(({ rule, to }) => [rule.method, to]);
      expect(requested("")).toEqual([["work-request", target]]);
      expect(requested(" and ENG-13")).toEqual([
        ["reference", target],
        ["reference", "linear:ENG-13"],
      ]);
    }
  });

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

  test("a URL or owner/repo#N keeps its own repo, from Slack and from another repo", () => {
    const url = message(5, "see https://github.com/acme/app/pull/7 please");
    expect(pairs(extract(seedModel, url, seen, []).links)).toEqual([
      `mentions>${PR}`,
    ]);
    const slackRef = message(5, "landed in acme/app#7");
    expect(pairs(extract(seedModel, slackRef, seen, []).links)).toEqual([
      `mentions>${PR}`,
    ]);
    const elsewhere = linkEvent(5, {
      subject: "github:acme/web/commit/c5",
      title: "pairs with acme/app#7",
      data: { repo: "acme/web" },
    });
    expect(pairs(extract(seedModel, elsewhere, seen, []).links)).toEqual([
      `mentions>${PR}`,
    ]);
  });

  test("an exact reference resolves unseen only when it names one subject in a repo the org has seen", () => {
    const issue = message(5, "https://github.com/acme/app/issues/9");
    expect(
      extract(seedModel, message(5, "acme/app#9"), seen, []).links
    ).toEqual([]);
    expect(pairs(extract(seedModel, issue, seen, []).links)).toEqual([
      "mentions>github:acme/app/issues/9",
    ]);
    expect(extract(seedModel, issue, seenAt({}), []).links).toEqual([]);
  });

  test("a URL into a repo or keyspace the org has never seen resolves nothing", () => {
    const thirdParty = message(
      5,
      "upstream fix https://github.com/vendor/lib/commit/abc1234 and https://linear.app/other/issue/OPS-4"
    );
    expect(extract(seedModel, thirdParty, seen, []).links).toEqual([]);
  });

  test("a deleted message has no current version", () => {
    const posted = message(5, "fixes ENG-12");
    const deleted = linkEvent(6, {
      subject: posted.subject,
      type: "slack.message.deleted",
    });
    expect(currentVersions([posted, deleted])).toEqual([]);
    expect(currentVersions([posted])).toEqual([posted]);
  });

  test("a join claimed by an unsigned producer or outside its namespace is only a candidate", () => {
    const forged = { ...pr(1, "merged"), producer: "agent" };
    const result = extract(seedModel, commit(5, { sha: "abc1234" }), seen, [
      forged,
    ]);
    expect(result.links).toEqual([]);
    expect(result.candidates.map((row) => [row.rule.method, row.to])).toEqual([
      ["merged-as", PR],
    ]);
  });

  test("a reopened PR takes branch candidates again", () => {
    const onBranch = commit(10, { branch: "retry-webhooks" });
    const history = [pr(1), pr(3, "merged")];
    expect(extract(seedModel, onBranch, seen, history).candidates).toEqual([]);
    expect(
      extract(seedModel, onBranch, seen, [...history, pr(5)]).candidates.map(
        (row) => row.to
      )
    ).toEqual([PR]);
  });

  test("a thread root arriving after its reply joins it, as in the other order", () => {
    const root = message(3, "Deploy plan");
    const reply = message(6, "looks good", "3.0");
    const link = [eventId(6), "replies_to", root.subject];
    const triple = (row: { from: string; rel: string; to: string }) => [
      row.from,
      row.rel,
      row.to,
    ];
    expect(extract(seedModel, reply, seen, [root]).links.map(triple)).toEqual([
      link,
    ]);
    expect(extract(seedModel, root, seen, [reply]).links.map(triple)).toEqual([
      link,
    ]);
  });

  test("a repeated reference keeps the cued occurrence", () => {
    const result = extract(
      seedModel,
      message(5, "ENG-12 broken. Fixes ENG-12"),
      seen,
      []
    );
    expect(result.links[0]?.evidence[0]?.cue).toBe("closing");
  });

  test("every found link stores as a valid link assertion", async () => {
    const found = [
      extract(seedModel, commit(5, { sha: "abc1234" }), seen, [pr(1)]),
      extract(seedModel, message(5, "Fixes ENG-12 and ENG-13"), seen, []),
      extract(seedModel, message(6, "ok", "3.0"), seen, [message(3, "root")]),
    ].flatMap((result) => result.links);
    expect(found).toHaveLength(4);
    const stored = await Effect.runPromise(
      Effect.forEach(found, (link) => assertionOf(link, "1.0.0"))
    );
    expect(
      stored.map((row) =>
        row.evidence.map(({ eventId: id, field, span }) =>
          [id, field, span?.start, span?.end].join(" ").trim()
        )
      )
    ).toEqual([
      [eventId(5), eventId(1)],
      [`${eventId(5)} title 6 12`, `${eventId(5)} text 6 12`],
      [`${eventId(5)} title 17 23`, `${eventId(5)} text 17 23`],
      [eventId(6), eventId(3)],
    ]);
  });

  test("owner-authored fields are never scanned for references", () => {
    const own = linkEvent(5, {
      subject: "github:acme/app/pull/9",
      data: { repo: "acme/app", base: "ENG-12-fix", mergeCommitSha: "#7" },
    });
    expect(extract(seedModel, own, seen, []).links).toEqual([]);
    const checks = linkEvent(5, {
      subject: "github:acme/app/check_suite/70",
      title: "Checks success on abc1234",
      data: { repo: "acme/app", branch: "eng-12-fix", sha: "abc1234" },
    });
    expect(extract(seedModel, checks, seen, []).links).toEqual([]);
  });

  const branched = (headRef: string) =>
    linkEvent(5, {
      subject: "github:acme/app/pull/9",
      title: "Retry deliveries",
      data: { repo: "acme/app", headRef },
    });

  test("a key in a PR's branch name, in any case and separator, cites its ticket", () => {
    for (const headRef of [
      "eng-12-retry-webhooks",
      "charlie/ENG-12",
      "feature/eng_12_retry",
      "fix-eng-12",
    ]) {
      const result = extract(seedModel, branched(headRef), seen, []);
      expect(pairs(result.links)).toEqual([`mentions>${TICKET}`]);
      expect(result.links[0]?.evidence[0]).toMatchObject({
        path: "data.headRef",
        pattern: "branch",
      });
      expect(result.candidates.map(({ to }) => to)).toEqual([TICKET]);
    }
  });

  test("a branch name without a known ticket key cites nothing", () => {
    for (const headRef of [
      "utf-8-fix",
      "release-2024",
      "eng-123",
      "eng-12x",
      "xyz-12",
      "beng-12",
    ]) {
      expect(extract(seedModel, branched(headRef), seen, []).links).toEqual([]);
    }
  });

  test("a key in any case, inside a path or followed by a dash, resolves to a seen ticket", () => {
    for (const text of [
      "fixed in eng-12 now",
      "see docs/ENG-12/notes",
      "branch ENG-12-retry is up",
      "(Eng-12)",
    ]) {
      expect(
        pairs(extract(seedModel, message(5, text), seen, []).links)
      ).toEqual([`mentions>${TICKET}`]);
    }
  });

  test("key-shaped words that name no seen ticket are not keys", () => {
    const text =
      "UTF-8 and utf-8, GPT-4, covid-19, SHA-256, ISO-8601, x-1, XYZ-12, ENG-120, ENG-12a, ENG-12_1";
    expect(extract(seedModel, message(5, text), seen, []).links).toEqual([]);
  });

  test("text a bot put in a message attachment is scanned", () => {
    const unfurl = linkEvent(5, {
      subject: "slack:C1/5.0",
      title: "Message in #eng",
      data: {
        channel: "C1",
        ts: "5.0",
        attachments: [{ title: "Deploy", text: "Resolves ENG-12\nacme/app#7" }],
      },
    });
    expect(
      pairs(extract(seedModel, unfurl, seen, []).links).toSorted()
    ).toEqual([`mentions>${PR}`, `mentions>${TICKET}`]);
  });
});
