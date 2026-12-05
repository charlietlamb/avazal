import type {
  Source,
  SourceKind,
  SourceSummary,
} from "@/ledger/api/contract/source";
import { at } from "@/ledger/api/mock/clock";
import { charlie } from "@/ledger/api/mock/seed/people";

const SOURCE_ID: Readonly<Partial<Record<SourceKind, string>>> = {
  slack: "src_slack",
  github: "src_github",
  linear: "src_linear",
  vercel: "src_vercel",
  capy: "src_capy",
};

const connected = (
  kind: SourceKind,
  name: string,
  status: Source["status"],
  lastEvent?: Source["lastEvent"]
): Source => ({
  id: SOURCE_ID[kind] ?? `src_${kind}`,
  kind,
  name,
  status,
  lastEvent,
  owner: charlie,
  visibility: "workspace",
  createdAt: at(40, "09:00"),
});

export const seedSources = (): Source[] => [
  connected("slack", "Slack", "disconnected", {
    at: at(0, "09:44"),
    title: "Priya posted in # releases",
  }),
  connected("github", "GitHub", "live", {
    at: at(0, "10:42"),
    title: "Charlie merged #1184 Ledger ingest for Linear",
    brief: "Charlie merged #1184",
  }),
  connected("linear", "Linear", "live", {
    at: at(0, "10:20"),
    title: "Dan moved ENG-418 to In progress",
  }),
  connected("vercel", "Vercel", "live", {
    at: at(0, "10:51"),
    title: "Deployed api to production",
  }),
  connected("capy", "Capy", "live", {
    at: at(1, "14:30"),
    title: "Capy finished a session on ENG-398",
    brief: "Finished a session on ENG-398",
  }),
  {
    id: "src_support_desk",
    kind: "webhook",
    name: "Support desk",
    status: "waiting",
    owner: charlie,
    visibility: "workspace",
    createdAt: at(0, "11:02"),
    webhook: {
      url: "https://in.avazal.com/w/autumn/support-desk",
      secretHint: "3f9a",
      fields: [
        { label: "Person", path: "requester.email" },
        { label: "Action", path: "event" },
        { label: "Subject", path: "ticket.subject" },
        { label: "Linked to", path: "ticket.linear_id" },
        { label: "Time", path: "created_at" },
      ],
    },
  },
];

export const SOURCE_CATALOG: readonly SourceSummary[] = [
  { id: "cat_sentry", kind: "sentry", name: "Sentry" },
  { id: "cat_notion", kind: "notion", name: "Notion" },
  { id: "cat_stripe", kind: "stripe", name: "Stripe" },
  { id: "cat_intercom", kind: "intercom", name: "Intercom" },
  { id: "cat_pagerduty", kind: "pagerduty", name: "PagerDuty" },
  { id: "cat_zendesk", kind: "zendesk", name: "Zendesk" },
  { id: "cat_webhook", kind: "webhook", name: "Webhook" },
];
