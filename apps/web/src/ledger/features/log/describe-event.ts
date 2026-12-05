import type { EventView } from "@/ledger/api/contract/event";

export type Lead =
  | "pr-merged"
  | "pr-open"
  | "success"
  | "warning"
  | "failure"
  | "neutral";

export type SummaryPart =
  | { readonly kind: "word"; readonly text: string }
  | { readonly kind: "chip"; readonly text: string; readonly lead?: Lead }
  | { readonly kind: "message"; readonly text: string };

export interface EventSummary {
  readonly parts: readonly SummaryPart[];
  readonly verb: string;
}

const word = (text: string): SummaryPart => ({ kind: "word", text });
const chip = (text: string, lead?: Lead): SummaryPart => ({
  kind: "chip",
  text,
  lead,
});

const text = (event: EventView, key: string) => String(event.data?.[key] ?? "");

const issue = (event: EventView) => `${text(event, "key")} ${event.title}`;

const pullRequest = (verb: string, lead: Lead) => (event: EventView) => ({
  verb,
  parts: [chip(`#${text(event, "number")} ${event.title}`, lead)],
});

const session = (verb: string) => (event: EventView) => ({
  verb,
  parts: [chip(issue(event))],
});

const STATE_LEAD: Readonly<Record<string, Lead>> = {
  Done: "success",
  "In progress": "warning",
};

const deployment = (verb: string, lead: Lead) => (event: EventView) => ({
  verb,
  parts: [
    chip(text(event, "project")),
    word("to"),
    chip(text(event, "target"), lead),
  ],
});

const SUMMARIES: Readonly<Record<string, (event: EventView) => EventSummary>> =
  {
    "slack.message.posted": (event) => ({
      verb: "in",
      parts: [
        chip(`# ${text(event, "channel")}`),
        { kind: "message", text: event.text ?? "" },
      ],
    }),
    "github.pull_request.opened": pullRequest("opened", "pr-open"),
    "github.pull_request.merged": pullRequest("merged", "pr-merged"),
    "github.pull_request.approved": pullRequest("approved", "pr-merged"),
    "github.pull_request.reviewed": pullRequest("reviewed", "pr-merged"),
    "github.pull_request.commented": pullRequest("commented on", "pr-open"),
    "github.pull_request.changes_requested": pullRequest(
      "requested changes on",
      "pr-open"
    ),
    "linear.issue.created": (event) => ({
      verb: "created",
      parts: [chip(issue(event))],
    }),
    "linear.issue.moved": (event) => ({
      verb: "moved",
      parts: [
        chip(issue(event)),
        word("to"),
        chip(
          text(event, "state"),
          STATE_LEAD[text(event, "state")] ?? "neutral"
        ),
      ],
    }),
    "vercel.deployment.succeeded": deployment("deployed", "success"),
    "vercel.deployment.failed": deployment("failed to deploy", "failure"),
    "capy.session.started": session("started a session on"),
    "capy.session.finished": session("finished a session on"),
  };

export const describeEvent = (event: EventView): EventSummary =>
  SUMMARIES[event.type]?.(event) ?? {
    verb: "",
    parts: [{ kind: "message", text: event.title }],
  };
