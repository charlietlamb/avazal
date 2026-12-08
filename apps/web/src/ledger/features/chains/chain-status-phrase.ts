import type { ChainStatus } from "@/ledger/api/contract/chain";

type Phrase = (detail: string | undefined) => string;

const on = (verb: string, detail: string | undefined) =>
  detail === undefined ? verb : `${verb} ${detail}`;

const PHRASES: Readonly<Record<string, Phrase>> = {
  "github.deployment.success": (detail) => on("Live on", detail ?? "prod"),
  "github.deployment.failure": (detail) => on("Deploy failed on", detail),
  "github.deployment.error": (detail) => on("Deploy failed on", detail),
  "vercel.deployment.succeeded": () => "Deployed",
  "vercel.deployment.failed": () => "Deploy failed",
  "slack.deployment.succeeded": () => "Live on production",
  "slack.deployment.failed": () => "Deploy failed on production",
  "github.pull_request.opened": () => "Opened PR",
  "github.pull_request.reopened": () => "Reopened PR",
  "github.pull_request.merged": () => "Merged",
  "github.pull_request.closed": () => "Closed PR",
  "github.issue.opened": () => "Opened issue",
  "github.issue.reopened": () => "Reopened issue",
  "github.issue.closed": () => "Closed issue",
  "github.review.approved": () => "Approved",
  "github.review.changes_requested": () => "Changes requested",
  "github.commit.pushed": (detail) => on("Pushed to", detail),
  "gmail.message.received": () => "Emailed",
  "gmail.message.sent": () => "Replied by email",
  "linear.issue.created": () => "Ticket created",
  "linear.issue.moved": (detail) => on("Moved to", detail),
};

export const chainStatusPhrase = ({ type, detail, title }: ChainStatus) =>
  PHRASES[type]?.(detail) ?? title;
