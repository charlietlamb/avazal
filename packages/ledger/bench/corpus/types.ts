export type Source = "slack" | "github" | "linear";

export type Explicitness = "id" | "paraphrase" | "vague" | "none";

export type Family =
  | "canonical"
  | "pr-no-ticket"
  | "relative-ref"
  | "slack-hotfix"
  | "vague-replies"
  | "topic-switch"
  | "late-answer"
  | "regression"
  | "revert"
  | "pr-two-tickets"
  | "ticket-many-prs"
  | "duplicate-tickets"
  | "lookalike"
  | "customer-relay"
  | "agent-pr"
  | "linear-slack-link"
  | "cross-channel";

export type Hardness =
  | "no-ticket-ref"
  | "branch-only"
  | "paraphrase-only"
  | "vague-reply"
  | "topic-switch"
  | "long-gap"
  | "lookalike"
  | "cross-channel"
  | "bot-author"
  | "multi-pr"
  | "multi-ticket"
  | "revert"
  | "duplicate"
  | "relative-ref"
  | "chatter-in-thread"
  | "typos"
  | "url-only"
  | "customer"
  | "no-slack"
  | "explicit";

export interface Person {
  readonly githubLogin: string;
  readonly id: string;
  readonly linearUserId: string;
  readonly name: string;
  readonly persona: string;
  readonly role: string;
  readonly slackUserId: string;
  readonly timezone: string;
}

export interface Channel {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly topic?: string;
}

export interface Repo {
  readonly fullName: string;
  readonly key: string;
}

export interface Org {
  readonly channels: readonly Channel[];
  readonly id: string;
  readonly linearApps: Readonly<Record<string, string>>;
  readonly linearTeams: readonly string[];
  readonly linearWorkspace: string;
  readonly name: string;
  readonly people: readonly Person[];
  readonly repos: readonly Repo[];
  readonly slackBots: Readonly<Record<string, string>>;
  readonly slackDomain: string;
  readonly slackTeamId: string;
}

export interface Ref {
  readonly rel: string;
  readonly to: string;
}

export interface CorpusEvent {
  readonly actor?: string;
  readonly at: string;
  readonly data?: Readonly<Record<string, unknown>>;
  readonly id: string;
  readonly refs: readonly Ref[];
  readonly source: Source;
  readonly subject: string;
  readonly text?: string;
  readonly title: string;
  readonly type: string;
  readonly url?: string;
}

export type Built = Omit<CorpusEvent, "id" | "at">;

export interface Draft {
  readonly at: string;
  readonly build: (resolve: Resolver) => Built;
  readonly explicitness: Explicitness;
  readonly slack?: {
    readonly key?: string;
    readonly channel?: string;
    readonly thread?: string;
  };
  readonly source: Source;
}

export interface Rooted {
  readonly channel: Channel;
  readonly permalink: string;
  readonly subject: string;
  readonly ts: string;
}

export interface Resolver {
  readonly root: (key: string) => Rooted;
  readonly text: (raw: string) => string;
  readonly ts: string;
}

export interface Story {
  readonly drafts: readonly Draft[];
  readonly explicitness: Explicitness;
  readonly family: Family;
  readonly hardness: readonly Hardness[];
  readonly id: string;
  readonly org: string;
  readonly title: string;
}

export interface Shared {
  readonly draft: Draft;
  readonly id: string;
  readonly kind: "standup" | "deploy-digest" | "weekly-summary";
  readonly org: string;
  readonly touches: readonly string[];
}

export interface Noise {
  readonly drafts: readonly Draft[];
  readonly kind: string;
  readonly org: string;
}

export interface Gold {
  readonly explicitness: Explicitness;
  readonly family: Family | "shared" | "noise";
  readonly story: string | null;
  readonly touches: readonly string[];
}
