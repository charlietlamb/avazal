import type { GitHubConnection } from "@/ledger/api/contract/github";

export const GITHUB_STATUS = {
  waiting: "Waiting for events",
  live: "Live",
  error: "Couldn’t record the first event",
  paused: "Paused",
  revoked: "Revoked",
  disconnected: "Disconnected",
} satisfies Record<GitHubConnection["status"], string>;
