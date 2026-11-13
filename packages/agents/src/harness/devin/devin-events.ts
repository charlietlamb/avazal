import type { RunState } from "@avazal/schema/agents/runs/events";
import { Option, Schema } from "effect";
import type { Framed } from "../harness";

export const DevinSession = Schema.Struct({
  session_id: Schema.String,
  url: Schema.String,
  status: Schema.String,
  status_detail: Schema.optional(Schema.NullOr(Schema.String)),
  pull_requests: Schema.Array(
    Schema.Struct({
      pr_url: Schema.String,
      pr_state: Schema.NullOr(Schema.String),
    })
  ),
});
export type DevinSession = typeof DevinSession.Type;

export const DevinMessage = Schema.Struct({
  event_id: Schema.String,
  source: Schema.String,
  message: Schema.String,
});
export type DevinMessage = typeof DevinMessage.Type;

export const DevinMessages = Schema.Struct({
  items: Schema.Array(DevinMessage),
  end_cursor: Schema.optional(Schema.NullOr(Schema.String)),
  has_next_page: Schema.optional(Schema.Boolean),
});

const WAITING = new Set(["waiting_for_user", "waiting_for_approval"]);
const RESUMABLE = new Set(["inactivity", "user_request"]);
const RUNNING = new Set(["new", "claimed", "resuming", "running"]);

export const devinState = (session: DevinSession): RunState => {
  if (session.status === "exit") {
    return "done";
  }
  if (session.status === "error") {
    return "failed";
  }
  const detail = session.status_detail ?? "";
  if (WAITING.has(detail)) {
    return "needs_input";
  }
  if (session.status === "suspended") {
    return RESUMABLE.has(detail) ? "review" : "failed";
  }
  if (detail === "finished") {
    return "review";
  }
  return RUNNING.has(session.status) ? "working" : "review";
};

const BUSY = new Set(["queued", "working"]);

export const isDevinQuiet = (session: DevinSession) =>
  !BUSY.has(devinState(session));

const PR_STATES = new Set(["open", "merged", "closed"]);

export const sessionEvents = (session: DevinSession): readonly Framed[] => [
  {
    event: {
      _tag: "StateChanged",
      state: devinState(session),
      ...(devinState(session) === "failed" && session.status_detail
        ? { detail: session.status_detail.replaceAll("_", " ") }
        : {}),
    },
    key: null,
    cursor: Option.none(),
  },
  ...session.pull_requests.map(({ pr_url, pr_state }) => {
    const state =
      pr_state !== null && PR_STATES.has(pr_state)
        ? (pr_state as "open" | "merged" | "closed")
        : "open";
    return {
      event: { _tag: "PullRequest" as const, url: pr_url, state },
      key: `pr:${pr_url}:${state}`,
      cursor: Option.none(),
    };
  }),
];

const REF =
  /<ref_(?:snippet|file)\s+file="([^"]+)"(?:\s+lines="([^"]+)")?\s*\/>/g;
const REPO_ROOT = /^\/home\/ubuntu\/repos\/[^/]+\//;

const readableText = (text: string) =>
  text.replace(REF, (_, file: string, lines: string | undefined) => {
    const path = file.replace(REPO_ROOT, "");
    return `\`${lines === undefined ? path : `${path}:${lines}`}\``;
  });

export const messageEvent = (message: DevinMessage): Framed => ({
  event:
    message.source === "devin"
      ? {
          _tag: "TextDone",
          partId: message.event_id,
          text: readableText(message.message),
        }
      : null,
  key: message.source === "devin" ? `m:${message.event_id}` : null,
  cursor: Option.none(),
});
