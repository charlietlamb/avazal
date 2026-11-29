import type { ConnectionAccessKind } from "@avazal/schema/agents/connections/access";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { CONNECTABLE, routesOf } from "@avazal/schema/agents/runs/routes";
import { Option, Schema } from "effect";

interface ConnectWaiting {
  readonly known: readonly AgentConnectionId[];
  readonly url: string;
}

export interface ConnectState {
  readonly access: ConnectionAccessKind;
  readonly failure: string | null;
  readonly harness: HarnessId;
  readonly waiting: ConnectWaiting | null;
}

const [FIRST = "claude"] = CONNECTABLE;

export const connectStart = (
  harness: HarnessId = FIRST,
  access: ConnectionAccessKind = routesOf(harness)[0] ?? "key"
): ConnectState => ({ access, failure: null, harness, waiting: null });

const ConnectSearch = Schema.Struct({
  connect: Schema.optional(Schema.Literal(true)),
  connectError: Schema.optional(Schema.NonEmptyTrimmedString),
});
type ConnectSearch = typeof ConnectSearch.Type;

const decodeSearch = Schema.decodeUnknownOption(ConnectSearch);

export const validateConnectSearch = (search: unknown): ConnectSearch =>
  Option.getOrElse(decodeSearch(search), () => ({}));

export const stateOfSearch = (search: ConnectSearch): ConnectState | null => {
  if (search.connectError !== undefined) {
    return { ...connectStart(), failure: search.connectError };
  }
  return search.connect === true ? connectStart() : null;
};
