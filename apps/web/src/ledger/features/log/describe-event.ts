import type { EventView } from "@/ledger/api/contract/event";
import { eventTitle } from "@/ledger/features/event/event-title";
import { channelOf } from "@/ledger/features/log/event-channel";
import {
  CHECKS,
  type CheckOutcome,
  checkedSha,
  checkOutcome,
} from "@/ledger/features/timeline/check-outcome";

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
  | { readonly kind: "message"; readonly text: string }
  | { readonly kind: "title"; readonly text: string };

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

const pullRequest = (verb: string, lead: Lead) => (event: EventView) => ({
  verb,
  parts: [chip(eventTitle(event), lead)],
});

const session = (verb: string) => (event: EventView) => ({
  verb,
  parts: [chip(eventTitle(event))],
});

const email = (verb: string) => (event: EventView) => ({
  verb,
  parts: [
    chip(event.title),
    { kind: "message" as const, text: event.text ?? "" },
  ],
});

const STATE_LEAD: Readonly<Record<string, Lead>> = {
  done: "success",
  "in progress": "warning",
};

const deployment = (verb: string, lead: Lead) => (event: EventView) => ({
  verb,
  parts: [
    chip(text(event, "project")),
    word("to"),
    chip(text(event, "target"), lead),
  ],
});

const CHECK_LEAD: Readonly<Record<CheckOutcome, Lead>> = {
  passed: "success",
  failed: "failure",
  skipped: "neutral",
};

const SUMMARIES: Readonly<Record<string, (event: EventView) => EventSummary>> =
  {
    "slack.message.posted": (event) => ({
      verb: "in",
      parts: [
        chip(`# ${channelOf(event) ?? ""}`),
        { kind: "message", text: event.text ?? "" },
      ],
    }),
    "gmail.message.received": email("emailed"),
    "gmail.message.sent": email("replied to"),
    "github.pull_request.opened": pullRequest("opened", "pr-open"),
    "github.pull_request.merged": pullRequest("merged", "pr-merged"),
    "github.review.approved": pullRequest("approved", "pr-merged"),
    "github.review.commented": pullRequest("reviewed", "pr-merged"),
    "github.review.changes_requested": pullRequest(
      "requested changes on",
      "pr-open"
    ),
    "github.comment.created": pullRequest("commented on", "pr-open"),
    "github.pull_request.closed": pullRequest("closed", "neutral"),
    "github.pull_request.edited": pullRequest("edited", "pr-open"),
    "github.pull_request.pushed": pullRequest("pushed to", "pr-open"),
    "linear.issue.assigned": (event) => ({
      verb: "assigned",
      parts: [
        chip(eventTitle(event)),
        ...(text(event, "assignee") === ""
          ? []
          : [word("to"), chip(text(event, "assignee"))]),
      ],
    }),
    "linear.comment.created": (event) => ({
      verb: "commented on",
      parts: [chip(eventTitle(event))],
    }),
    "github.commit.pushed": (event) => ({
      verb: "pushed",
      parts: [
        chip(event.title),
        ...(text(event, "branch") === ""
          ? []
          : [word("to"), chip(text(event, "branch"))]),
      ],
    }),
    [CHECKS]: (event) => ({
      verb: "ran checks on",
      parts: [chip(checkedSha(event) ?? "", CHECK_LEAD[checkOutcome(event)])],
    }),
    "linear.issue.created": (event) => ({
      verb: "created",
      parts: [chip(eventTitle(event))],
    }),
    "linear.issue.moved": (event) => ({
      verb: "moved",
      parts: [
        chip(eventTitle(event)),
        word("to"),
        chip(
          text(event, "state"),
          STATE_LEAD[text(event, "state").toLowerCase()] ?? "neutral"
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
    parts: [{ kind: "title", text: event.title }],
  };
