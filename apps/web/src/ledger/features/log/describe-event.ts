import type { EventView } from "@/ledger/api/contract/event";
import {
  type WorkState,
  workStateOf,
} from "@/ledger/components/state-icon/work-state";
import { eventTitle } from "@/ledger/features/event/event-title";
import { channelOf } from "@/ledger/features/log/event-channel";
import {
  CHECK_RUN,
  CHECKS,
  checkedSha,
  checkState,
} from "@/ledger/features/timeline/check-outcome";
import { deployVerb } from "@/ledger/features/timeline/deploy-outcome";

export type SummaryPart =
  | { readonly kind: "word"; readonly text: string }
  | {
      readonly kind: "chip";
      readonly text: string;
      readonly state?: WorkState;
      readonly locked?: boolean;
    }
  | { readonly kind: "message"; readonly text: string }
  | { readonly kind: "title"; readonly text: string };

export interface EventSummary {
  readonly parts: readonly SummaryPart[];
  readonly verb: string;
}

const word = (text: string): SummaryPart => ({ kind: "word", text });
const chip = (text: string, state?: WorkState): SummaryPart => ({
  kind: "chip",
  text,
  state,
});

const text = (event: EventView, key: string) => String(event.data?.[key] ?? "");

const slackChannel = (event: EventView, name: string | undefined) =>
  name
    ? {
        kind: "chip" as const,
        text: `# ${name}`,
        locked: event.data?.restricted === true,
      }
    : { kind: "chip" as const, text: "private channel", locked: true };

const recording = (verb: string) => (event: EventView) => ({
  verb,
  parts: [slackChannel(event, text(event, "name"))],
});

const titled = (verb: string) => (event: EventView) => ({
  verb,
  parts: [chip(eventTitle(event), workStateOf(event))],
});

const email = (verb: string) => (event: EventView) => ({
  verb,
  parts: [
    chip(event.title),
    { kind: "message" as const, text: event.text ?? "" },
  ],
});

const deployment = (verb: string) => (event: EventView) => ({
  verb,
  parts: [
    chip(text(event, "project")),
    word("to"),
    chip(text(event, "target"), workStateOf(event)),
  ],
});

const toProduction = (event: EventView) => ({
  verb: deployVerb(event),
  parts: [chip("production", workStateOf(event))],
});

const checkChip = (event: EventView) =>
  chip(checkedSha(event) ?? "", checkState(event));

const SUMMARIES: Readonly<Record<string, (event: EventView) => EventSummary>> =
  {
    "slack.message.posted": (event) => ({
      verb: "in",
      parts: [
        slackChannel(event, channelOf(event)),
        { kind: "message", text: event.text ?? "" },
      ],
    }),
    "avazal.source.target_added": recording("started recording"),
    "avazal.source.target_removed": recording("stopped recording"),
    "gmail.message.received": email("emailed"),
    "gmail.message.sent": email("replied to"),
    "github.pull_request.opened": titled("opened"),
    "github.pull_request.merged": titled("merged"),
    "github.review.approved": titled("approved"),
    "github.review.commented": titled("reviewed"),
    "github.review.changes_requested": titled("requested changes on"),
    "github.comment.created": titled("commented on"),
    "github.pull_request.closed": titled("closed"),
    "github.pull_request.edited": titled("edited"),
    "github.pull_request.pushed": titled("pushed to"),
    "github.issue.opened": titled("opened"),
    "github.issue.closed": titled("closed"),
    "github.issue.reopened": titled("reopened"),
    "linear.issue.assigned": (event) => ({
      verb: "assigned",
      parts: [
        chip(eventTitle(event)),
        ...(text(event, "assignee") === ""
          ? []
          : [word("to"), chip(text(event, "assignee"))]),
      ],
    }),
    "linear.comment.created": titled("commented on"),
    "github.commit.pushed": (event) => ({
      verb: "pushed",
      parts: [
        chip(event.title),
        ...(text(event, "branch") === ""
          ? []
          : [word("to"), chip(text(event, "branch"))]),
      ],
    }),
    [CHECKS]: (event) => ({ verb: "ran checks on", parts: [checkChip(event)] }),
    [CHECK_RUN]: (event) => ({
      verb: `ran ${text(event, "name")} on`,
      parts: [checkChip(event)],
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
        chip(text(event, "state"), workStateOf(event)),
      ],
    }),
    "vercel.deployment.succeeded": deployment("deployed"),
    "vercel.deployment.failed": deployment("failed to deploy"),
    "slack.deployment.started": toProduction,
    "slack.deployment.succeeded": toProduction,
    "slack.deployment.failed": toProduction,
    "capy.session.started": titled("started a session on"),
    "capy.session.finished": titled("finished a session on"),
  };

export const describeEvent = (event: EventView): EventSummary =>
  SUMMARIES[event.type]?.(event) ?? {
    verb: "",
    parts: [{ kind: "title", text: event.title }],
  };
