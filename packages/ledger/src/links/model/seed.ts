import { WORK_REQUEST } from "../extract/work-request";
import type { LinkModel } from "./link-model";

const CLUSTER_BAR = 0.97;
const SHARED_BAR = 0.95;
const SHOW = 0.5;
const DAY = 24;
const MINUTE = 60;

const relation = (
  name: string,
  behaviour: "cluster" | "shared" | "context",
  inverse: string,
  description: string,
  options: {
    aliases?: string[];
    inverseAliases?: string[];
    choosable?: boolean;
  } = {}
) => ({
  name,
  behaviour,
  inverse,
  aliases: options.aliases ?? [],
  inverseAliases: [inverse, ...(options.inverseAliases ?? [])],
  description,
  choosable: options.choosable ?? false,
});

const fields = (author: "owner" | "human" | "agent", paths: string[]) =>
  paths.map((path) => ({ path, author }));

type RuleRow = (typeof LinkModel.Encoded)["rules"][number];

const scored = (
  method: string,
  rule: Partial<RuleRow>,
  bar: number
): RuleRow => {
  const judged = method.startsWith("judge-");
  return {
    method,
    kind: judged ? "judgement" : "similarity",
    level: "exact",
    spread: ["one"],
    status: "candidate",
    show: SHOW,
    bar,
    ...(judged ? { question: "relation" } : {}),
    ...rule,
  };
};

const cued = ["closing", "linking", "key", "branch", "url"];

export const seed = {
  version: "1.3.10",
  relations: [
    relation(
      "implements",
      "cluster",
      "implemented_by",
      "A does the work B asks for",
      { aliases: ["fixes", "closes", "resolves"], choosable: true }
    ),
    relation(
      "child_of",
      "cluster",
      "parent_of",
      "A is part of B: a review, check or commit",
      { aliases: ["reviews", "checks"], inverseAliases: ["merged_as"] }
    ),
    relation(
      "discusses",
      "cluster",
      "discussed_in",
      "A is a conversation about exactly B's work",
      { choosable: true }
    ),
    relation(
      "about",
      "cluster",
      "subject_of",
      "A concerns the piece of work whose work item B names; written only by work-level rules"
    ),
    relation(
      "follow_up_of",
      "shared",
      "followed_up_by",
      "A reports a problem B caused, reverts B, or is follow-up work on B after B merged or shipped",
      { aliases: ["regression_of", "caused_by", "reverts"], choosable: true }
    ),
    relation("ships", "shared", "shipped_by", "A delivers B", {
      aliases: ["deploys", "contains"],
      choosable: true,
    }),
    relation(
      "touches",
      "shared",
      "touched_by",
      "A covers B among several, such as a standup or digest",
      { choosable: true }
    ),
    relation(
      "refs",
      "context",
      "referenced_by",
      "A points at related but separate work",
      { aliases: ["references", "relates_to"], choosable: true }
    ),
    relation(
      "mentions",
      "context",
      "mentioned_by",
      "A names B and claims nothing"
    ),
    relation(
      "replies_to",
      "context",
      "replied_by",
      "A sits in B's conversation; says nothing about which work A is about",
      { aliases: ["reply_to", "in_reply_to"] }
    ),
  ],
  roles: [
    {
      name: "change",
      subject: "github:*/pull/*",
      anchor: true,
      fields: [
        ...fields("owner", [
          "data.headRef",
          "data.headSha",
          "data.createdAt",
          "data.base",
          "data.mergeCommitSha",
          "data.repo",
          "data.state",
        ]),
        ...fields("human", ["title", "text", "data.labels"]),
      ],
    },
    {
      name: "ticket",
      subject: "linear:* | github:*/issues/*",
      anchor: true,
      fields: [
        ...fields("owner", [
          "data.key",
          "data.state",
          "data.assignee",
          "data.createdAt",
        ]),
        ...fields("human", ["title", "text"]),
      ],
    },
    {
      name: "commit",
      subject: "github:*/commit/*",
      anchor: false,
      fields: [
        ...fields("owner", ["data.sha", "data.repo", "data.branch"]),
        ...fields("human", ["title", "text"]),
      ],
    },
    {
      name: "check",
      subject: "github:*/check_suite/* | github:*/check_run/*",
      anchor: false,
      fields: fields("owner", ["title", "data"]),
    },
    {
      name: "release",
      subject: "github:*/deployments/*",
      anchor: false,
      fields: fields("owner", ["data.sha", "data.repo", "data.environment"]),
    },
    {
      name: "message",
      subject: "slack:* | gmail:*",
      anchor: false,
      fields: [
        ...fields("owner", [
          "data.ts",
          "data.threadTs",
          "data.channel",
          "data.author",
          "data.mentions",
        ]),
        ...fields("human", ["title", "text"]),
      ],
    },
    {
      name: "session",
      subject: "agent:*",
      anchor: false,
      fields: fields("agent", ["title", "text", "data"]),
    },
  ],
  producers: [
    { name: "github", signed: true },
    { name: "slack", signed: true },
    { name: "gmail", signed: true },
    { name: "agent", signed: false },
  ],
  patterns: [
    {
      name: "url",
      scope: "exact",
      regex: String.raw`https?://(?:github\.com/(?<owner>[\w.-]+)/(?<repo>[\w.-]+)/(?<kind>pull|issues|commit)/(?<id>(?:(?<=commit/)[0-9a-f]{1,40}|(?<!commit/)\d+))|linear\.app/(?<workspace>[\w-]+)/issue/(?<key>[A-Za-z][A-Za-z0-9]*-\d+))(?:[/?#][^\s<>|"')\]}\x60]*)?(?=$|\|[^<>\r\n]*>|[\s<>"')\]}\x60]|[.,!;:](?=$|\s|[<>"')\]}\x60]))`,
      subject: "github:$<owner>/$<repo>/$<kind>/$<id> | linear:$<key:upper>",
    },
    {
      name: "slack-permalink",
      scope: "keyspace",
      regex: String.raw`https?://[\w.-]+\.slack\.com/archives/(?<channel>[A-Z0-9]+)/p(?<s>\d{10})(?<us>\d{6})`,
      subject: "slack:$<channel>:$<s>.$<us>",
    },
    {
      name: "repo-ref",
      scope: "exact",
      regex: String.raw`(?<![\w/])(?<owner>[\w.-]+)/(?<repo>[\w.-]+)#(?<n>\d{1,7})\b`,
      subject:
        "github:$<owner>/$<repo>/pull/$<n> | github:$<owner>/$<repo>/issues/$<n>",
    },
    {
      name: "key",
      scope: "keyspace",
      regex: String.raw`(?<!\w)(?<space>[A-Za-z][A-Za-z0-9]{1,9})-(?<n>\d{1,7})(?!\w)`,
      subject: "linear:$<space:upper>-$<n>",
    },
    {
      name: "branch",
      scope: "keyspace",
      regex: String.raw`(?<![A-Za-z0-9])(?<space>[A-Za-z][A-Za-z0-9]{1,9})[-_](?<n>\d{1,7})(?![A-Za-z0-9])`,
      subject: "linear:$<space:upper>-$<n>",
      fields: ["data.headRef"],
    },
    {
      name: "number",
      scope: "repo",
      regex: String.raw`(?:\b(?:[Pp][Rr]|[Pp]ull [Rr]equest)\s*#?\s*|(?<![\w/&])#)(?<n>\d{1,7})\b`,
      subject: "github:$<repo>/pull/$<n> | github:$<repo>/issues/$<n>",
    },
  ],
  keys: [
    {
      name: "commit-sha",
      owner: "commit",
      claim: ["data.sha"],
      match: ["data.sha"],
      from: ["release"],
      unique: true,
      same: ["repo"],
      live: false,
    },
    {
      name: "merge-sha",
      owner: "change",
      claim: ["data.mergeCommitSha"],
      match: ["data.sha"],
      from: ["commit", "release"],
      unique: true,
      same: ["repo"],
      live: false,
    },
    {
      name: "thread",
      owner: "message",
      claim: ["data.ts"],
      match: ["data.threadTs"],
      from: ["message"],
      unique: true,
      same: ["channel"],
      live: false,
    },
    {
      name: "addressed",
      owner: "message",
      claim: ["data.mentions"],
      match: ["data.author"],
      from: ["message"],
      unique: true,
      same: ["channel"],
      live: false,
      within: 5 * MINUTE,
      unless: ["data.parent"],
      earliest: true,
    },
    {
      name: "resumed",
      owner: "message",
      claim: ["data.author"],
      match: ["data.author"],
      from: ["message"],
      unique: true,
      same: ["channel"],
      live: false,
      within: 5 * MINUTE,
      unless: ["data.parent"],
      after: "addressed",
    },
    {
      name: "branch",
      owner: "change",
      claim: ["data.headRef"],
      match: ["data.branch"],
      from: ["commit", "session"],
      unique: false,
      same: ["repo"],
      live: true,
    },
  ],
  cues: [
    { name: WORK_REQUEST, words: [] },
    {
      name: "closing",
      words: [
        "close",
        "closes",
        "closed",
        "closing",
        "fix",
        "fixes",
        "fixed",
        "fixing",
        "resolve",
        "resolves",
        "resolved",
        "resolving",
        "complete",
        "completes",
        "completed",
        "completing",
      ],
    },
    {
      name: "linking",
      words: [
        "ref",
        "refs",
        "references",
        "part of",
        "related to",
        "contributes to",
        "toward",
        "towards",
      ],
    },
    {
      name: "against",
      words: [
        "unrelated",
        "not related",
        "probably not",
        "ignore me",
        "ignore this",
        "ignore that",
        "separate",
        "different issue",
        "different rollout",
        "different thing",
        "different bug",
        "not sure if",
        "not sure whether",
        "by mistake",
        "wrong link",
        "wrong ticket",
        "wrong pr",
        "wrong issue",
        "tangential",
        "aside",
      ],
    },
  ],
  signals: [
    {
      name: "thread",
      kind: "conversation",
      hours: 14 * DAY,
      via: ["replies_to"],
      limit: 10,
    },
    { name: "words", kind: "lexical", hours: 30 * DAY, limit: 10 },
    { name: "meaning", kind: "embedding", hours: 30 * DAY, limit: 10 },
    { name: "people", kind: "people", hours: 14 * DAY, limit: 10 },
    { name: "recent", kind: "time", hours: 2 * DAY, limit: 10 },
    {
      name: "shipped",
      kind: "graph",
      hours: 2 * DAY,
      via: ["ships", "child_of", "implements"],
      limit: 10,
    },
    {
      name: "usual",
      kind: "history",
      hours: 30 * DAY,
      via: ["about", "discusses"],
      limit: 10,
    },
  ],
  nouls: [
    {
      name: "same-subject",
      question: "Are A and B about the same feature, bug or change?",
      companion: false,
    },
    {
      name: "same-people",
      question: "Do A and B involve the same people?",
      companion: false,
    },
    {
      name: "close-in-time",
      question:
        "Did A happen while B was active or soon after B merged, shipped or closed?",
      companion: false,
    },
    {
      name: "problem-or-follow-up",
      question: "Does A report a problem caused by B, or follow-up work on B?",
      companion: false,
    },
    {
      name: "shared-object",
      question:
        "Do A and B name the same file, endpoint, error, customer or ticket?",
      companion: false,
    },
    {
      name: "same-conversation",
      question: "Does A continue a conversation that is already about B?",
      companion: false,
    },
    {
      name: "any-relation",
      question: "Does any of the listed relations hold from A to B?",
      companion: true,
    },
  ],
  rules: [
    { method: "writer", kind: "asserted" },
    { method: "decision", kind: "decision" },
    {
      method: "against",
      kind: "reference",
      cue: "against",
      rel: "mentions",
      status: "context",
    },
    {
      method: "merged-as",
      kind: "structure",
      key: ["merge-sha"],
      from: ["commit"],
      to: ["change"],
      rel: "child_of",
      status: "candidate",
    },
    {
      method: "ships",
      kind: "structure",
      key: ["commit-sha", "merge-sha"],
      from: ["release"],
      to: ["change", "commit"],
      rel: "ships",
      status: "candidate",
    },
    {
      method: "thread",
      kind: "structure",
      key: ["thread"],
      from: ["message"],
      to: ["message"],
      rel: "replies_to",
      status: "candidate",
    },
    {
      method: "addressed",
      kind: "structure",
      key: ["addressed", "resumed"],
      from: ["message"],
      to: ["message"],
      rel: "replies_to",
      status: "candidate",
    },
    {
      method: "branch",
      kind: "structure",
      key: ["branch"],
      from: ["commit", "session"],
      to: ["change"],
      rel: "child_of",
      status: "candidate",
      prior: 0.97,
    },
    {
      method: "cross-ref",
      kind: "reference",
      from: ["change"],
      to: ["change"],
      rel: "refs",
      status: "context",
      prior: 0.97,
    },
    {
      method: WORK_REQUEST,
      kind: "reference",
      cue: WORK_REQUEST,
      names: ["one"],
      from: ["message"],
      to: ["anchor"],
      rel: "mentions",
      status: "context",
    },
    {
      method: "reference",
      kind: "reference",
      rel: "mentions",
      status: "context",
      prior: 0.95,
    },
    scored(
      "score-run",
      {
        given: ["url", "number"],
        from: ["session"],
        to: ["change"],
        rel: "implements",
      },
      CLUSTER_BAR
    ),
    scored(
      "judge-run",
      {
        given: ["url", "number"],
        from: ["session"],
        to: ["change"],
        rel: "implements",
      },
      CLUSTER_BAR
    ),
    scored(
      "score-cued",
      {
        given: cued,
        from: ["change", "commit", "session"],
        to: ["ticket"],
        rel: "implements",
      },
      CLUSTER_BAR
    ),
    scored(
      "judge-cued",
      {
        given: cued,
        from: ["change", "commit", "session"],
        to: ["ticket"],
        rel: "implements",
      },
      CLUSTER_BAR
    ),
    scored(
      "score-touches",
      {
        spread: ["many"],
        from: ["message", "session"],
        to: ["anchor"],
        rel: "touches",
      },
      SHARED_BAR
    ),
    scored(
      "judge-touches",
      {
        spread: ["many"],
        from: ["message", "session"],
        to: ["anchor"],
        rel: "touches",
      },
      SHARED_BAR
    ),
    scored(
      "score-about",
      {
        level: "work",
        names: ["none", "one"],
        from: ["message", "session", "commit"],
        to: ["anchor"],
        rel: "about",
      },
      CLUSTER_BAR
    ),
    scored(
      "judge-about",
      {
        level: "work",
        question: "any",
        names: ["none", "one"],
        from: ["message", "session", "commit"],
        to: ["anchor"],
        rel: "about",
      },
      CLUSTER_BAR
    ),
    scored(
      "judge-follow-up",
      {
        from: ["message", "change", "ticket"],
        to: ["change"],
        rel: "follow_up_of",
      },
      SHARED_BAR
    ),
    scored(
      "score-discusses",
      { from: ["message"], to: ["change", "ticket"], rel: "discusses" },
      CLUSTER_BAR
    ),
    scored(
      "judge-discusses",
      { from: ["message"], to: ["change", "ticket"], rel: "discusses" },
      CLUSTER_BAR
    ),
    scored(
      "score-implements",
      { from: ["change", "session"], to: ["ticket"], rel: "implements" },
      CLUSTER_BAR
    ),
    scored(
      "judge-implements",
      { from: ["change", "session"], to: ["ticket"], rel: "implements" },
      CLUSTER_BAR
    ),
    scored(
      "score-ships",
      {
        spread: ["one", "many"],
        from: ["release"],
        to: ["change"],
        rel: "ships",
      },
      SHARED_BAR
    ),
    scored(
      "judge-ships",
      {
        spread: ["one", "many"],
        from: ["release"],
        to: ["change"],
        rel: "ships",
      },
      SHARED_BAR
    ),
    {
      method: "judge-relation",
      kind: "judgement",
      level: "exact",
      question: "choice",
      spread: ["one"],
      from: ["any"],
      to: ["anchor"],
      status: "candidate",
      show: SHOW,
      bars: {
        implements: CLUSTER_BAR,
        discusses: CLUSTER_BAR,
        follow_up_of: SHARED_BAR,
        ships: SHARED_BAR,
        touches: SHARED_BAR,
      },
    },
  ],
} satisfies typeof LinkModel.Encoded;
