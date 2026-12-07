import type { ServerOutput } from "@/ledger/api/contract/server-operations";

export const SOURCE_KINDS = [
  "slack",
  "github",
  "linear",
  "vercel",
  "capy",
  "webhook",
  "sentry",
  "notion",
  "stripe",
  "intercom",
  "pagerduty",
  "zendesk",
  "gmail",
] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];

export type Source = ServerOutput<"sources.get">;

export interface SourceSummary {
  readonly id: string;
  readonly kind: SourceKind;
  readonly name: string;
}

export type CatalogEntry = ServerOutput<"sources.catalog">["items"][number];

export type SourceStatus = Source["status"];

export type WebhookField = Source["webhook"]["fields"][number];

export type Delivery = ServerOutput<"deliveries.list">["items"][number];

export type DeliveryStatus = Delivery["status"];

export type NewSource = Pick<Source, "kind" | "name">;
