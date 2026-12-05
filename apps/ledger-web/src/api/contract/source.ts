import type { PersonRef } from "@/api/contract/person";

export type SourceKind =
  | "slack"
  | "github"
  | "linear"
  | "vercel"
  | "capy"
  | "webhook"
  | "sentry"
  | "notion"
  | "stripe"
  | "intercom"
  | "pagerduty"
  | "zendesk";

export type SourceStatus = "live" | "disconnected" | "waiting";

export interface SourceSummary {
  readonly id: string;
  readonly kind: SourceKind;
  readonly name: string;
}

export interface WebhookField {
  readonly label: string;
  readonly path: string;
}

interface WebhookConfig {
  readonly fields: readonly WebhookField[];
  readonly secretHint: string;
  readonly url: string;
}

export interface Source extends SourceSummary {
  readonly createdAt: string;
  readonly lastEvent?: {
    readonly at: string;
    readonly brief?: string;
    readonly title: string;
  };
  readonly owner: PersonRef;
  readonly status: SourceStatus;
  readonly visibility: "workspace" | "private";
  readonly webhook?: WebhookConfig;
}

export interface SourceWithSecret extends Source {
  readonly secret: string;
}

export type DeliveryStatus = "accepted" | "duplicate" | "rejected";

export interface Delivery {
  readonly error?: string;
  readonly eventId?: string;
  readonly id: string;
  readonly receivedAt: string;
  readonly sourceId: string;
  readonly status: DeliveryStatus;
}
