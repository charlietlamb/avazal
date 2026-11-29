import type { ConnectionAccessKind } from "@avazal/schema/agents/connections/access";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { Option, Schema } from "effect";

export type PastedAccess = Exclude<ConnectionAccessKind, "oauth">;

export type ConnectStep =
  | { readonly _tag: "Routes" }
  | {
      readonly _tag: "Route";
      readonly access: PastedAccess;
      readonly harness: HarnessId;
    }
  | {
      readonly _tag: "Waiting";
      readonly harness: HarnessId;
      readonly known: readonly AgentConnectionId[];
      readonly url: string;
    }
  | { readonly _tag: "Connected"; readonly id: AgentConnectionId }
  | { readonly _tag: "Broken"; readonly id: AgentConnectionId }
  | { readonly _tag: "Failed"; readonly reason: string };

export type SavedStep = Extract<ConnectStep, { _tag: "Connected" | "Broken" }>;

const ConnectSearch = Schema.Struct({
  connect: Schema.optional(Schema.Literal(true)),
  connected: Schema.optional(AgentConnectionId),
  connectError: Schema.optional(Schema.NonEmptyTrimmedString),
});
type ConnectSearch = typeof ConnectSearch.Type;

const decodeSearch = Schema.decodeUnknownOption(ConnectSearch);

export const validateConnectSearch = (search: unknown): ConnectSearch =>
  Option.getOrElse(decodeSearch(search), () => ({}));

export const stepOfSearch = (search: ConnectSearch): ConnectStep | null => {
  if (search.connectError !== undefined) {
    return { _tag: "Failed", reason: search.connectError };
  }
  if (search.connected !== undefined) {
    return { _tag: "Connected", id: search.connected };
  }
  return search.connect === true ? { _tag: "Routes" } : null;
};
