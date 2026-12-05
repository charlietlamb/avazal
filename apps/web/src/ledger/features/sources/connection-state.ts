import type { GitHubConnection } from "@/ledger/api/contract/github";
import type { LinearConnection } from "@/ledger/api/contract/linear";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { STATUS_LABEL } from "@/ledger/components/status/status-label";

interface ConnectionState {
  readonly label: string;
  readonly status: SourceStatus;
}

const WAITING = { status: "waiting", label: STATUS_LABEL.waiting } as const;
const LIVE = { status: "live", label: STATUS_LABEL.live } as const;
const DISCONNECTED = {
  status: "disconnected",
  label: STATUS_LABEL.disconnected,
} as const;
const ACCESS_REMOVED = {
  status: "disconnected",
  label: "Access removed",
} as const;

export const GITHUB_STATUS = {
  waiting: WAITING,
  live: LIVE,
  error: { status: "disconnected", label: "Needs attention" },
  paused: { status: "waiting", label: "Paused" },
  revoked: ACCESS_REMOVED,
  disconnected: DISCONNECTED,
} satisfies Record<GitHubConnection["status"], ConnectionState>;

export const LINEAR_STATUS = {
  waiting: WAITING,
  live: LIVE,
  revoked: ACCESS_REMOVED,
  disconnected: DISCONNECTED,
} satisfies Record<LinearConnection["status"], ConnectionState>;
