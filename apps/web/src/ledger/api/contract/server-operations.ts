import type { Schema } from "effect";
import type { ServerSchemas } from "@/ledger/api/contract/server-schemas";

export type None = Record<string, never>;

type Sent<Payload> = Payload extends Schema.Schema.Any
  ? Schema.Schema.Encoded<Payload>
  : None;

type ServerOperations = {
  readonly [Name in keyof ServerSchemas]: {
    readonly input: Sent<ServerSchemas[Name][0]>;
    readonly output: Schema.Schema.Encoded<ServerSchemas[Name][1]>;
  };
};

export type ServerOutput<Name extends keyof ServerOperations> =
  ServerOperations[Name]["output"];

export type ServerInput<Name extends keyof ServerOperations> =
  ServerOperations[Name]["input"];

export type DashboardOperations = Pick<
  ServerOperations,
  | "apps.list"
  | "deliveries.list"
  | "events.get"
  | "events.search"
  | "events.watch"
  | "inbox.counts"
  | "inbox.get"
  | "inbox.list"
  | "inbox.mark"
  | "inbox.seen"
  | "inbox.settings"
  | "inbox.tune"
  | "inbox.unmark"
  | "keys.create"
  | "keys.list"
  | "keys.revoke"
  | "links.decide"
  | "members.list"
  | "people.decide"
  | "people.directory"
  | "people.merge"
  | "people.suggestions"
  | "people.unlink"
  | "runs.list"
  | "runs.retry"
  | "settings.get"
  | "sources.catalog"
  | "sources.connect"
  | "sources.create"
  | "sources.disconnect"
  | "sources.get"
  | "sources.list"
  | "sources.remove"
  | "sources.rotateSecret"
  | "sources.update"
  | "targets.list"
  | "targets.set"
  | "triggers.channels"
  | "triggers.recordedChannels"
  | "triggers.organizationChannels"
  | "triggers.create"
  | "triggers.delete"
  | "triggers.events"
  | "triggers.get"
  | "triggers.list"
  | "triggers.update"
  | "work.get"
  | "work.list"
>;
