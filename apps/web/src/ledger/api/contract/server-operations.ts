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

export type DashboardOperations = Pick<
  ServerOperations,
  "members.list" | "settings.get" | "work.get" | "work.list"
>;
