import {
  type ConnectionSource,
  isConnection,
  type ServerStatus,
  type Source,
  type SourceStatus,
} from "@/ledger/api/contract/source";
import { STATUS_LABEL } from "@/ledger/components/status/status-label";

interface ConnectionState {
  readonly label: string;
  readonly status: SourceStatus;
}

export const CONNECTION_STATE = {
  waiting: { status: "waiting", label: STATUS_LABEL.waiting },
  live: { status: "live", label: STATUS_LABEL.live },
  error: { status: "disconnected", label: "Needs attention" },
  paused: { status: "waiting", label: "Paused" },
  revoked: { status: "disconnected", label: "Access removed" },
  disconnected: { status: "disconnected", label: STATUS_LABEL.disconnected },
} satisfies Record<ServerStatus, ConnectionState>;

const DEAD: ReadonlySet<ServerStatus> = new Set(["disconnected", "revoked"]);

export const isActive = (status: ServerStatus) => !DEAD.has(status);

export const ownsConnection = (source: ConnectionSource) =>
  source.kind !== "slack" || source.slack.connected;

export const holdsConnection = (source: Source) =>
  isConnection(source) && (source.kind === "slack" || isActive(source.status));
