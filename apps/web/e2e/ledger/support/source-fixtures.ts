import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import type {
  CatalogEntry,
  Source,
  Target,
} from "@/ledger/api/contract/source";

const BASE = {
  owner: { name: "Fixture Admin", id: "per_fixture" },
  visibility: "workspace",
  createdAt: "2026-12-06T10:00:00.000Z",
} as const;

type Status = Source["status"];

const enabledOf = (status: Status) =>
  status !== "disconnected" && status !== "revoked";

interface LastEvent {
  readonly at: string;
  readonly title: string;
}

export interface GitHubInstallation {
  readonly account: string;
  readonly installationId: string;
  readonly lastEvent?: LastEvent;
  readonly manageUrl: string;
  readonly repositories: number;
  readonly status: Status;
}

export const githubSourceId = (installationId: string) =>
  `src_gh_${installationId}`;

export const appSource = ({
  account,
  installationId,
  lastEvent,
  manageUrl,
  repositories,
  status,
}: GitHubInstallation): Source => ({
  ...BASE,
  id: githubSourceId(installationId),
  kind: "github",
  name: account,
  status,
  enabled: enabledOf(status),
  ...(lastEvent ? { lastEvent } : {}),
  github: {
    via: "app",
    installationId,
    account,
    manageUrl,
    repositories,
    scope: DEFAULT_GITHUB_SCOPE,
  },
});

type SlackDetail = Extract<Source, { kind: "slack" }>["slack"];

export const slackSource = (
  fields: Pick<Source, "id" | "name" | "status">,
  slack: Partial<SlackDetail> = {}
): Source => ({
  ...BASE,
  ...fields,
  kind: "slack",
  enabled: enabledOf(fields.status),
  slack: {
    teamId: "T_FIXTURE",
    connected: true,
    people: 1,
    organization: false,
    ...slack,
  },
});

export const linearSource = (fields: {
  readonly organizationId: string;
  readonly name: string;
  readonly status: Status;
}): Source => ({
  ...BASE,
  id: `src_${fields.organizationId}`,
  kind: "linear",
  name: fields.name,
  status: fields.status,
  enabled: enabledOf(fields.status),
  linear: { organizationId: fields.organizationId, urlKey: "acme" },
});

export const webhookSource = (
  fields: Pick<Source, "id" | "name" | "status">,
  kind: "webhook" | "github" = "webhook"
): Source => {
  const endpoint = {
    url: `https://example.invalid/webhooks/in/${fields.id}`,
    secretHint: "",
  };
  const common = { ...BASE, ...fields, enabled: enabledOf(fields.status) };
  return kind === "github"
    ? { ...common, kind, github: { via: "webhook", ...endpoint } }
    : { ...common, kind, webhook: { ...endpoint, fields: [] } };
};

const CATALOG: Readonly<Record<CatalogEntry["kind"], CatalogEntry>> = {
  webhook: {
    id: "cat_webhook",
    kind: "webhook",
    name: "Webhook",
    connects: ["webhook"],
  },
  github: {
    id: "cat_github",
    kind: "github",
    name: "GitHub",
    connects: ["oauth", "webhook"],
    target: "repo",
  },
  slack: {
    id: "cat_slack",
    kind: "slack",
    name: "Slack",
    connects: ["oauth"],
    target: "channel",
  },
  linear: {
    id: "cat_linear",
    kind: "linear",
    name: "Linear",
    connects: ["oauth"],
    target: "team",
  },
  gmail: {
    id: "cat_gmail",
    kind: "gmail",
    name: "Gmail",
    connects: ["oauth"],
    target: "label",
  },
};

export const catalogOf = (...kinds: readonly CatalogEntry["kind"][]) => ({
  items: kinds.map((kind) => CATALOG[kind]),
});

export const targetPage = (items: readonly Target[]) => ({
  items,
  nextCursor: null,
});
