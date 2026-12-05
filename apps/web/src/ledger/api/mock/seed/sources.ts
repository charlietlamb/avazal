import type { CatalogEntry, Source } from "@/ledger/api/contract/source";
import { at } from "@/ledger/api/mock/clock";
import { charlie } from "@/ledger/api/mock/seed/people";

const WEBHOOK_ORIGIN = "https://in.avazal.com/w/autumn";

type Base = Pick<
  Source,
  "createdAt" | "id" | "kind" | "name" | "owner" | "visibility" | "webhook"
>;

const base = (
  slug: string,
  name: string,
  kind: Source["kind"],
  fields: Source["webhook"]["fields"] = []
): Base => ({
  id: `src_${slug.replaceAll("-", "_")}`,
  kind,
  name,
  owner: charlie,
  visibility: "workspace",
  createdAt: at(40, "09:00"),
  webhook: {
    url: `${WEBHOOK_ORIGIN}/${slug}`,
    secretHint: "3f9a",
    fields,
  },
});

export const seedSources = (): Source[] => [
  {
    ...base("slack", "Slack", "slack"),
    status: "disconnected",
    enabled: false,
    lastEvent: { at: at(0, "09:44"), title: "Priya posted in # releases" },
  },
  {
    ...base("github", "GitHub", "github"),
    status: "live",
    enabled: true,
    lastEvent: {
      at: at(0, "10:42"),
      title: "Charlie merged #1184 Ledger ingest for Linear",
    },
  },
  {
    ...base("support-desk", "Support desk", "webhook", [
      { label: "Person", path: "requester.email" },
      { label: "Action", path: "event" },
      { label: "Subject", path: "ticket.subject" },
      { label: "Linked to", path: "ticket.linear_id" },
      { label: "Time", path: "created_at" },
    ]),
    createdAt: at(0, "11:02"),
    status: "waiting",
    enabled: true,
  },
];

export const SOURCE_CATALOG: readonly CatalogEntry[] = [
  { id: "cat_webhook", kind: "webhook", name: "Webhook" },
  { id: "cat_github", kind: "github", name: "GitHub" },
  { id: "cat_slack", kind: "slack", name: "Slack" },
];
