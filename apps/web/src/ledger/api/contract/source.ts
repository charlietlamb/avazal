import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";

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

export type ServerStatus = Source["status"];

export type SourceStatus = "live" | "waiting" | "disconnected";

type GithubSource = Extract<Source, { kind: "github" }>;

type GithubApp = Extract<GithubSource["github"], { via: "app" }>;

export type GithubAppSource = GithubSource & { readonly github: GithubApp };

export type ConnectionSource =
  | Extract<Source, { kind: "slack" | "linear" | "gmail" }>
  | GithubAppSource;

export const isGithubApp = (source: Source): source is GithubAppSource =>
  source.kind === "github" && source.github.via === "app";

export const isConnection = (source: Source): source is ConnectionSource =>
  source.kind === "slack" ||
  source.kind === "linear" ||
  source.kind === "gmail" ||
  isGithubApp(source);

export type WebhookField = Extract<
  Source,
  { kind: "webhook" }
>["webhook"]["fields"][number];

export interface Endpoint {
  readonly fields: readonly WebhookField[];
  readonly secretHint: string;
  readonly url: string;
}

export const endpointOf = (source: Source): Endpoint | undefined => {
  if (source.kind === "webhook") {
    return source.webhook;
  }
  return source.kind === "github" && source.github.via === "webhook"
    ? { ...source.github, fields: [] }
    : undefined;
};

export type Delivery = ServerOutput<"deliveries.list">["items"][number];

export type DeliveryStatus = Delivery["status"];

export type NewSource = Pick<ServerInput<"sources.create">, "kind" | "name">;

export type Target = ServerOutput<"targets.list">["items"][number];
