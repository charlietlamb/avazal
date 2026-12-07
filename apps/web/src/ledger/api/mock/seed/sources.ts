import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import type { CatalogEntry, Source } from "@/ledger/api/contract/source";
import { at } from "@/ledger/api/mock/clock";
import { charlie } from "@/ledger/api/mock/seed/people";

const WEBHOOK_ORIGIN = "https://in.avazal.com/w/autumn";

const common = (slug: string, name: string) => ({
  id: `src_${slug.replaceAll("-", "_")}`,
  name,
  owner: charlie,
  visibility: "workspace" as const,
  createdAt: at(40, "09:00"),
  enabled: true,
});

export const seedSources = (): Source[] => [
  {
    ...common("slack", "Slack"),
    kind: "slack",
    slack: {
      teamId: "T_TEST",
      connected: false,
      people: 3,
      organization: false,
    },
    status: "disconnected",
    enabled: false,
    lastEvent: { at: at(0, "09:44"), title: "Priya posted in # releases" },
  },
  {
    ...common("github", "GitHub"),
    kind: "github",
    github: {
      via: "app",
      installationId: "1",
      account: "autumn",
      manageUrl:
        "https://github.com/organizations/autumn/settings/installations/1",
      repositories: 3,
      scope: DEFAULT_GITHUB_SCOPE,
    },
    status: "live",
    lastEvent: {
      at: at(0, "10:42"),
      title: "Charlie merged #1184 Ledger ingest for Linear",
    },
  },
  {
    ...common("support-desk", "Support desk"),
    kind: "webhook",
    webhook: {
      url: `${WEBHOOK_ORIGIN}/support-desk`,
      secretHint: "3f9a",
      fields: [
        { label: "Person", path: "requester.email" },
        { label: "Action", path: "event" },
        { label: "Subject", path: "ticket.subject" },
        { label: "Linked to", path: "ticket.linear_id" },
        { label: "Time", path: "created_at" },
      ],
    },
    createdAt: at(0, "11:02"),
    status: "waiting",
  },
  {
    ...common("linear", "Linear"),
    kind: "linear",
    linear: { organizationId: "lin_autumn", urlKey: "autumn" },
    status: "live",
    lastEvent: { at: at(0, "10:20"), title: "Dana moved AVA-212 to In review" },
  },
  {
    ...common("gmail", "Gmail"),
    kind: "gmail",
    gmail: { email: "charlie@autumn.dev", labels: ["INBOX"] },
    visibility: "private",
    status: "live",
    lastEvent: {
      at: at(0, "09:58"),
      title: "Checkout is broken since yesterday",
    },
  },
];

export const SOURCE_CATALOG: readonly CatalogEntry[] = [
  {
    id: "cat_webhook",
    kind: "webhook",
    name: "Webhook",
    connects: ["webhook"],
  },
  {
    id: "cat_github",
    kind: "github",
    name: "GitHub",
    connects: ["oauth", "webhook"],
    target: "repo",
  },
  {
    id: "cat_slack",
    kind: "slack",
    name: "Slack",
    connects: ["oauth"],
    target: "channel",
  },
  {
    id: "cat_linear",
    kind: "linear",
    name: "Linear",
    connects: ["oauth"],
    target: "team",
  },
  {
    id: "cat_gmail",
    kind: "gmail",
    name: "Gmail",
    connects: ["oauth"],
    target: "label",
  },
];
