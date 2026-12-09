import { createHash } from "node:crypto";
import { slackRedirectUrl } from "@avazal/search/text/slack";
import type {
  Channel,
  Draft,
  Explicitness,
  Family,
  Hardness,
  Noise,
  Org,
  Ref,
  Rooted,
  Shared,
  Story,
} from "./types";

const YEAR = "2026";

export const hex = (seed: string, length = 40) =>
  createHash("sha1").update(seed).digest("hex").slice(0, length);

const numberOf = (seed: string, digits: number) =>
  Number.parseInt(hex(seed, 12), 16) % 10 ** digits;

export const isoAt = (at: string) => {
  const [day, time] = at.split(" ");
  const clock = time.length === 5 ? `${time}:00` : time;
  return new Date(`${YEAR}-${day}T${clock}Z`).toISOString();
};

const compact = (fields: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        !(Array.isArray(value) && value.length === 0)
    )
  );

const provenance = (
  data: Record<string, unknown>,
  owner: ReadonlySet<string>,
  authored: "human" | "agent",
  hasText: boolean
) =>
  Object.fromEntries([
    ...(hasText ? [["text", authored]] : []),
    ...Object.keys(data).map((field) => [
      `data.${field}`,
      owner.has(field) ? "owner" : authored,
    ]),
    ["occurredAt", "owner"],
  ]);

const SLACK_OWNER = new Set([
  "ts",
  "threadTs",
  "channel",
  "teamId",
  "author",
  "botId",
  "parent",
  "subtype",
]);

const GITHUB_HUMAN = new Set(["labels", "requestedReviewers"]);

const NON_SLUG = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-|-$/g;
const PR_PLACEHOLDER = /\{\{pr:([^}]+)\}\}/g;
const LINEAR_PLACEHOLDER = /\{\{lin:([^}]+)\}\}/g;
const DIGITS = /^\d+$/;
const HANDLE = /@([a-z]+)\b/g;
const WHITESPACE = /\s+/g;
const MENTION = /<@([UW][A-Z0-9]+)>/g;
const LINK = /<(https?:[^>|]+)>/g;
const BARE_URL = /(^|[\s(])(https?:\/\/[^\s)>]+[^\s)>.,!?:;'"])/g;

const slugOf = (title: string) =>
  title
    .toLowerCase()
    .replace(NON_SLUG, "-")
    .replace(EDGE_DASHES, "")
    .slice(0, 60);

const STATE_TYPES: Record<string, string> = {
  Triage: "triage",
  Backlog: "backlog",
  Todo: "unstarted",
  "In Progress": "started",
  "In Review": "started",
  Done: "completed",
  Canceled: "canceled",
  Duplicate: "canceled",
};

interface PullRecord {
  readonly author: string;
  readonly base: string;
  readonly branch: string;
  readonly headSha: string;
  mergeSha?: string;
  readonly number: number;
  readonly repo: string;
  readonly title: string;
}

interface TicketRecord {
  assignee?: string;
  readonly key: string;
  readonly labels?: readonly string[];
  readonly linearId: string;
  priority?: string;
  project?: string;
  state: string;
  readonly team: string;
  readonly title: string;
}

export interface TicketSpec {
  readonly assignee?: string;
  readonly labels?: readonly string[];
  readonly priority?: "Urgent" | "High" | "Medium" | "Low" | "No priority";
  readonly project?: string;
  readonly state?: string;
  readonly text?: string;
  readonly title: string;
}

export interface PullSpec {
  readonly adds?: number;
  readonly base?: string;
  readonly body?: string;
  readonly branch: string;
  readonly commits?: number;
  readonly dels?: number;
  readonly draft?: boolean;
  readonly files?: number;
  readonly labels?: readonly string[];
  readonly reviewers?: readonly string[];
  readonly title: string;
}

export interface SlackOptions {
  readonly files?: readonly string[];
  readonly key?: string;
}

type PullRef = number | string;

export const kit = (org: Org) => {
  const pulls = new Map<string, PullRecord>();
  const tickets = new Map<string, TicketRecord>();

  const person = (id: string) => {
    const found = org.people.find((candidate) => candidate.id === id);
    if (!found) {
      throw new Error(`${org.id}: unknown person ${id}`);
    }
    return found;
  };

  const channel = (key: string) => {
    const found = org.channels.find((candidate) => candidate.key === key);
    if (!found) {
      throw new Error(`${org.id}: unknown channel ${key}`);
    }
    return found;
  };

  const repoOf = (ref: PullRef) => {
    const [repoKey, number] =
      typeof ref === "number"
        ? [org.repos[0].key, ref]
        : [ref.split("#")[0], Number(ref.split("#")[1])];
    const repo = org.repos.find((candidate) => candidate.key === repoKey);
    if (!repo) {
      throw new Error(`${org.id}: unknown repo ${repoKey}`);
    }
    return { repo: repo.fullName, number };
  };

  const pullKey = (ref: PullRef) => {
    const { repo, number } = repoOf(ref);
    return `${repo}#${number}`;
  };

  const pull = (ref: PullRef) => {
    const found = pulls.get(pullKey(ref));
    if (!found) {
      throw new Error(`${org.id}: PR ${String(ref)} used before it was opened`);
    }
    return found;
  };

  const ticketOf = (key: string) => {
    const found = tickets.get(key);
    if (!found) {
      throw new Error(`${org.id}: ticket ${key} used before it was created`);
    }
    return found;
  };

  const pullUrl = (ref: PullRef) => {
    const { repo, number } = repoOf(ref);
    return `https://github.com/${repo}/pull/${number}`;
  };

  const ticketUrl = (key: string) =>
    `https://linear.app/${org.linearWorkspace}/issue/${key}/${slugOf(ticketOf(key).title)}`;

  const expand = (raw: string) =>
    raw
      .replace(PR_PLACEHOLDER, (_, ref: string) =>
        pullUrl(DIGITS.test(ref) ? Number(ref) : ref)
      )
      .replace(LINEAR_PLACEHOLDER, (_, key: string) => ticketUrl(key));

  const githubLogin = (by: string) =>
    by.endsWith("[bot]") ? by : person(by).githubLogin;

  const githubActor = (by: string) =>
    by.endsWith("[bot]")
      ? `github:bot:${by}`
      : `github:user:${githubLogin(by)}`;

  const githubData = (
    fields: Record<string, unknown>,
    by: string,
    hasTitle: boolean,
    hasText: boolean
  ) => {
    const data = compact(fields);
    const bot = by.endsWith("[bot]");
    const role = (field: string) => {
      if (bot) {
        return "agent";
      }
      return GITHUB_HUMAN.has(field) ? "human" : "owner";
    };
    return {
      ...data,
      provenance: Object.fromEntries([
        ...Object.keys(data).map((field) => [`data.${field}`, role(field)]),
        ...(hasTitle ? [["title", bot ? "agent" : "human"]] : []),
        ...(hasText ? [["text", bot ? "agent" : "human"]] : []),
      ]),
    };
  };

  const linearActor = (by: string) =>
    org.linearApps[by] === undefined
      ? `linear:user:${person(by).linearUserId}`
      : `linear:app:${org.linearApps[by]}`;

  const handleOf = (match: string, name: string) => {
    if (name === "here" || name === "channel") {
      return `<!${name}>`;
    }
    const found = org.people.find((candidate) => candidate.id === name);
    return found ? `<@${found.slackUserId}>` : match;
  };

  const slackText = (raw: string) =>
    raw
      .replace(HANDLE, handleOf)
      .replace(BARE_URL, (_, lead: string, url: string) => `${lead}<${url}>`);

  const fileOf = (name: string, ts: string) => ({
    name,
    link: `https://files.slack.com/files-pri/${org.slackTeamId}-F${hex(name + ts, 9).toUpperCase()}/${name.toLowerCase().replace(WHITESPACE, "_")}`,
  });

  const slackData = (message: {
    readonly ts: string;
    readonly where: Channel;
    readonly parent: Rooted | undefined;
    readonly by: string;
    readonly bot: string | undefined;
    readonly text: string;
    readonly files: readonly string[];
  }) =>
    compact({
      ts: message.ts,
      threadTs: message.parent?.ts,
      channel: message.where.id,
      channelName: message.where.name,
      channelTopic: message.where.topic,
      teamId: org.slackTeamId,
      parent: message.parent?.subject,
      author:
        message.bot === undefined ? person(message.by).slackUserId : undefined,
      botId: message.bot,
      subtype: message.bot === undefined ? undefined : "bot_message",
      mentions: [
        ...new Set(Array.from(message.text.matchAll(MENTION), (m) => m[1])),
      ],
      links: [...new Set(Array.from(message.text.matchAll(LINK), (m) => m[1]))],
      files: message.files.map((name) => fileOf(name, message.ts)),
    });

  const slackMessage = (
    by: string,
    at: string,
    explicitness: Explicitness,
    raw: string,
    place: { readonly channel?: string; readonly thread?: string },
    options: SlackOptions
  ): Draft => ({
    at: isoAt(at),
    source: "slack",
    explicitness,
    slack: { key: options.key, ...place },
    build: (resolve) => {
      const where =
        place.thread === undefined
          ? channel(place.channel ?? "")
          : resolve.root(place.thread).channel;
      const parent =
        place.thread === undefined ? undefined : resolve.root(place.thread);
      const bot = org.slackBots[by];
      const text = slackText(resolve.text(expand(raw)));
      const data = slackData({
        ts: resolve.ts,
        where,
        parent,
        by,
        bot,
        text,
        files: options.files ?? [],
      });
      return {
        source: "slack",
        type: "slack.message.posted",
        subject: `slack:${where.id}:${resolve.ts}`,
        actor:
          bot === undefined
            ? `slack:user:${org.slackTeamId}:${person(by).slackUserId}`
            : `slack:bot:${org.slackTeamId}:${bot}`,
        title: `Message in #${where.name}`,
        text,
        url: slackRedirectUrl(org.slackTeamId, where.id, resolve.ts),
        data: {
          ...data,
          provenance: provenance(
            data,
            SLACK_OWNER,
            bot === undefined ? "human" : "agent",
            text !== ""
          ),
        },
        refs:
          parent === undefined
            ? []
            : [{ to: parent.subject, rel: "replies_to" }],
      };
    },
  });

  const say = (
    channelKey: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    text: string,
    options: SlackOptions = {}
  ) =>
    slackMessage(by, at, explicitness, text, { channel: channelKey }, options);

  const reply = (
    thread: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    text: string,
    options: SlackOptions = {}
  ) => slackMessage(by, at, explicitness, text, { thread }, options);

  const linearDraft = (
    at: string,
    explicitness: Explicitness,
    event: () => {
      readonly type: string;
      readonly subject: string;
      readonly title: string;
      readonly actor: string;
      readonly url: string;
      readonly text?: string;
      readonly owner: Record<string, unknown>;
      readonly human: Record<string, unknown>;
    }
  ): Draft => {
    const made = event();
    return {
      at: isoAt(at),
      source: "linear",
      explicitness,
      build: () => {
        const owner = compact(made.owner);
        const human = compact(made.human);
        return {
          source: "linear",
          type: made.type,
          subject: made.subject,
          title: made.title,
          actor: made.actor,
          url: made.url,
          ...(made.text === undefined ? {} : { text: made.text }),
          data: {
            ...owner,
            ...human,
            provenance: Object.fromEntries([
              ["title", "human"],
              ...Object.keys(owner).map((field) => [`data.${field}`, "owner"]),
              ...(made.text === undefined ? [] : [["text", "human"]]),
              ...Object.keys(human).map((field) => [`data.${field}`, "human"]),
            ]),
          },
          refs: [],
        };
      },
    };
  };

  const issueOwner = (record: TicketRecord) => ({
    key: record.key,
    linearId: record.linearId,
    state: record.state,
    stateType: STATE_TYPES[record.state] ?? "unstarted",
    team: record.team,
    assignee: record.assignee,
    priority: record.priority,
    project: record.project,
  });

  const ticket = (
    key: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    spec: TicketSpec
  ) => {
    if (tickets.has(key)) {
      throw new Error(`${org.id}: ticket ${key} created twice`);
    }
    const record: TicketRecord = {
      key,
      linearId: `${hex(`${org.id}:${key}`, 8)}-${hex(key, 4)}-4${hex(`${key}a`, 3)}-a${hex(`${key}b`, 3)}-${hex(`${key}c`, 12)}`,
      title: spec.title,
      team: key.split("-")[0],
      state: spec.state ?? "Todo",
      assignee:
        spec.assignee === undefined ? undefined : person(spec.assignee).name,
      priority: spec.priority,
      project: spec.project,
      labels: spec.labels,
    };
    tickets.set(key, record);
    const snapshot = { ...record };
    return linearDraft(at, explicitness, () => ({
      type: "linear.issue.created",
      subject: `linear:${key}`,
      title: snapshot.title,
      actor: linearActor(by),
      url: ticketUrl(key),
      text: spec.text,
      owner: issueOwner(snapshot),
      human: { labels: snapshot.labels },
    }));
  };

  const move = (key: string, by: string, at: string, state: string) => {
    const record = ticketOf(key);
    record.state = state;
    const snapshot = { ...record };
    return linearDraft(at, "id", () => ({
      type: "linear.issue.moved",
      subject: `linear:${key}`,
      title: snapshot.title,
      actor: linearActor(by),
      url: ticketUrl(key),
      owner: issueOwner(snapshot),
      human: { labels: snapshot.labels },
    }));
  };

  const assign = (key: string, by: string, at: string, assignee: string) => {
    const record = ticketOf(key);
    record.assignee = person(assignee).name;
    const snapshot = { ...record };
    return linearDraft(at, "id", () => ({
      type: "linear.issue.assigned",
      subject: `linear:${key}`,
      title: snapshot.title,
      actor: linearActor(by),
      url: ticketUrl(key),
      owner: issueOwner(snapshot),
      human: { labels: snapshot.labels },
    }));
  };

  const comment = (
    key: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    text: string
  ): Draft => {
    const record = ticketOf(key);
    const commentId = `${hex(`${key}:${at}:${text}`, 8)}-${hex(text, 4)}-4${hex(at, 3)}-b${hex(by, 3)}-${hex(`${text}${at}`, 12)}`;
    const base = linearDraft(at, explicitness, () => ({
      type: "linear.comment.created",
      subject: `linear:${key}`,
      title: record.title,
      actor: linearActor(by),
      url: `${ticketUrl(key)}#comment-${commentId.slice(0, 8)}`,
      text,
      owner: { key, commentId },
      human: {},
    }));
    return {
      ...base,
      build: (resolve) => {
        const built = base.build(resolve);
        return { ...built, text: resolve.text(expand(text)) };
      },
    };
  };

  const githubDraft = (
    at: string,
    explicitness: Explicitness,
    build: (
      resolve: Parameters<Draft["build"]>[0]
    ) => ReturnType<Draft["build"]>
  ): Draft => ({ at: isoAt(at), source: "github", explicitness, build });

  const pullFields = (
    record: PullRecord,
    spec: PullSpec | undefined,
    state: string
  ) => ({
    repo: record.repo,
    number: record.number,
    state,
    headRef: record.branch,
    headSha: record.headSha,
    base: record.base,
    mergeCommitSha: state === "merged" ? record.mergeSha : undefined,
    author: record.author,
    draft: spec?.draft ?? false,
    commits: spec?.commits,
    changedFiles: spec?.files,
    additions: spec?.adds,
    deletions: spec?.dels,
  });

  const specs = new Map<string, PullSpec>();
  const bodies = new Map<string, string | undefined>();

  const pr = (
    ref: PullRef,
    by: string,
    at: string,
    explicitness: Explicitness,
    spec: PullSpec
  ) => {
    const key = pullKey(ref);
    if (pulls.has(key)) {
      throw new Error(`${org.id}: PR ${key} opened twice`);
    }
    const { repo, number } = repoOf(ref);
    const record: PullRecord = {
      repo,
      number,
      title: spec.title,
      branch: spec.branch,
      headSha: hex(`head:${key}`),
      author: githubLogin(by),
      base: spec.base ?? "main",
    };
    pulls.set(key, record);
    specs.set(key, spec);
    bodies.set(key, spec.body);
    return githubDraft(at, explicitness, (resolve) => {
      const body =
        spec.body === undefined ? undefined : resolve.text(expand(spec.body));
      return {
        source: "github",
        type: "github.pull_request.opened",
        subject: `github:${repo}/pull/${number}`,
        actor: githubActor(by),
        title: spec.title,
        ...(body === undefined ? {} : { text: body }),
        url: pullUrl(ref),
        data: githubData(
          {
            ...pullFields(record, spec, "open"),
            labels: spec.labels,
            requestedReviewers: spec.reviewers?.map(githubLogin),
          },
          by,
          true,
          body !== undefined
        ),
        refs: [],
      };
    });
  };

  const settled = (
    ref: PullRef,
    by: string,
    at: string,
    kind: "merged" | "closed"
  ) => {
    const record = pull(ref);
    const key = pullKey(ref);
    if (kind === "merged") {
      record.mergeSha = hex(`merge:${key}`);
    }
    const snapshot = { ...record };
    const spec = specs.get(key);
    return githubDraft(at, "id", (resolve) => {
      const raw = bodies.get(key);
      const body = raw === undefined ? undefined : resolve.text(expand(raw));
      return {
        source: "github",
        type: `github.pull_request.${kind}`,
        subject: `github:${snapshot.repo}/pull/${snapshot.number}`,
        actor: githubActor(by),
        title: snapshot.title,
        ...(body === undefined ? {} : { text: body }),
        url: pullUrl(ref),
        data: githubData(
          { ...pullFields(snapshot, spec, kind), labels: spec?.labels },
          by,
          true,
          body !== undefined
        ),
        refs:
          kind === "merged"
            ? [
                {
                  to: `github:${snapshot.repo}/commit/${snapshot.mergeSha}`,
                  rel: "merged_as",
                },
              ]
            : [],
      };
    });
  };

  const merge = (ref: PullRef, by: string, at: string) =>
    settled(ref, by, at, "merged");
  const close = (ref: PullRef, by: string, at: string) =>
    settled(ref, by, at, "closed");

  const review = (
    ref: PullRef,
    by: string,
    at: string,
    state: "approved" | "changes_requested" | "commented",
    text?: string,
    explicitness: Explicitness = "id"
  ) => {
    const record = pull(ref);
    const reviewId = numberOf(`review:${pullKey(ref)}:${by}:${at}`, 10);
    return githubDraft(at, explicitness, () => ({
      source: "github",
      type: `github.review.${state}`,
      subject: `github:${record.repo}/pull/${record.number}`,
      actor: githubActor(by),
      title: `Review ${state} on ${record.repo}#${record.number}`,
      ...(text === undefined ? {} : { text }),
      url: `${pullUrl(ref)}#pullrequestreview-${reviewId}`,
      data: githubData(
        {
          repo: record.repo,
          number: record.number,
          state,
          commitSha: record.headSha,
          reviewId,
        },
        by,
        false,
        text !== undefined
      ),
      refs: [],
    }));
  };

  const remark = (
    ref: PullRef,
    by: string,
    at: string,
    explicitness: Explicitness,
    text: string
  ) => {
    const record = pull(ref);
    const commentId = numberOf(`comment:${pullKey(ref)}:${by}:${at}`, 10);
    return githubDraft(at, explicitness, (resolve) => ({
      source: "github",
      type: "github.comment.created",
      subject: `github:${record.repo}/pull/${record.number}`,
      actor: githubActor(by),
      title: `Comment on ${record.repo}#${record.number}`,
      text: resolve.text(expand(text)),
      url: `${pullUrl(ref)}#issuecomment-${commentId}`,
      data: githubData(
        { repo: record.repo, number: record.number, commentId },
        by,
        false,
        true
      ),
      refs: [],
    }));
  };

  const commitDraft = (
    repo: string,
    branch: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    message: string,
    files: readonly string[]
  ) => {
    const sha = hex(`commit:${repo}:${branch}:${at}:${message}`);
    return githubDraft(at, explicitness, () => ({
      source: "github",
      type: "github.commit.pushed",
      subject: `github:${repo}/commit/${sha}`,
      actor: githubActor(by),
      title: message.split("\n", 1)[0] ?? sha,
      text: message,
      url: `https://github.com/${repo}/commit/${sha}`,
      data: githubData(
        {
          repo,
          sha,
          branch,
          author: githubLogin(by),
          modified: files,
        },
        by,
        true,
        true
      ),
      refs: [],
    }));
  };

  const push = (
    ref: PullRef,
    by: string,
    at: string,
    message: string,
    files: readonly string[] = [],
    explicitness: Explicitness = "id"
  ) => {
    const record = pull(ref);
    return commitDraft(
      record.repo,
      record.branch,
      by,
      at,
      explicitness,
      message,
      files
    );
  };

  const pushMain = (
    repoKey: string,
    by: string,
    at: string,
    explicitness: Explicitness,
    message: string,
    files: readonly string[] = []
  ) => {
    const repo = org.repos.find((candidate) => candidate.key === repoKey);
    if (!repo) {
      throw new Error(`${org.id}: unknown repo ${repoKey}`);
    }
    return commitDraft(
      repo.fullName,
      "main",
      by,
      at,
      explicitness,
      message,
      files
    );
  };

  const checks = (
    ref: PullRef,
    at: string,
    conclusion: "success" | "failure" | "cancelled"
  ) => {
    const record = pull(ref);
    const suiteId = numberOf(`suite:${pullKey(ref)}:${at}`, 11);
    const short = record.headSha.slice(0, 7);
    return githubDraft(at, "id", () => ({
      source: "github",
      type: "github.check_suite.completed",
      subject: `github:${record.repo}/check_suite/${suiteId}`,
      actor: "github:bot:github-actions[bot]",
      title: `Checks ${conclusion} on ${short}`,
      data: githubData(
        {
          repo: record.repo,
          sha: record.headSha,
          branch: record.branch,
          status: "completed",
          conclusion,
          app: "github-actions",
          pullRequests: [record.number],
        },
        "github-actions[bot]",
        false,
        false
      ),
      refs: [],
    }));
  };

  const deploy = (
    refs: readonly PullRef[],
    by: string,
    at: string,
    options: {
      readonly env?: string;
      readonly text?: string;
      readonly state?: string;
    } = {}
  ) => {
    const last = pull(refs.at(-1) ?? refs[0]);
    const sha = last.mergeSha ?? last.headSha;
    const environment = options.env ?? "production";
    const state = options.state ?? "success";
    const deploymentId = numberOf(
      `deploy:${last.repo}:${sha}:${environment}`,
      9
    );
    return githubDraft(at, "id", () => ({
      source: "github",
      type: `github.deployment.${state}`,
      subject: `github:${last.repo}/deployments/${deploymentId}`,
      actor: githubActor(by),
      title: `Deployment to ${environment}: ${state}`,
      ...(options.text === undefined ? {} : { text: options.text }),
      data: githubData(
        {
          repo: last.repo,
          sha,
          branch: "main",
          environment,
          state,
          deploymentId,
        },
        by,
        false,
        options.text !== undefined
      ),
      refs: [
        { to: `github:${last.repo}/commit/${sha}`, rel: "ships" },
      ] satisfies Ref[],
    }));
  };

  return {
    say,
    reply,
    ticket,
    move,
    assign,
    comment,
    pr,
    review,
    remark,
    push,
    pushMain,
    checks,
    merge,
    close,
    deploy,
  };
};

export const story = (
  meta: {
    readonly id: string;
    readonly org: string;
    readonly title: string;
    readonly family: Family;
    readonly explicitness: Explicitness;
    readonly hardness: readonly Hardness[];
  },
  drafts: readonly Draft[]
): Story => ({ ...meta, drafts });

export const shared = (meta: Omit<Shared, "draft">, draft: Draft): Shared => ({
  ...meta,
  draft,
});

export const noise = (
  org: string,
  kind: string,
  drafts: readonly Draft[]
): Noise => ({
  org,
  kind,
  drafts,
});
