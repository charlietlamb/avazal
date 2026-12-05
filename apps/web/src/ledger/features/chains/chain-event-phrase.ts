import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";

export type PhraseTone = "muted" | "ink" | "mono";

export interface PhraseSegment {
  readonly text: string;
  readonly tone: PhraseTone;
}

const muted = (text: string): PhraseSegment => ({ text, tone: "muted" });
const ink = (text: unknown): PhraseSegment => ({
  text: String(text ?? ""),
  tone: "ink",
});
const mono = (text: unknown): PhraseSegment => ({
  text: String(text ?? ""),
  tone: "mono",
});
const prefixed = (prefix: string, value: unknown) =>
  value === undefined ? undefined : `${prefix}${value}`;

const pullRequest = (event: EventView) =>
  ink(prefixed("#", event.data?.number));

const startedInSession = (chain?: Chain) =>
  chain?.items.some((event) => event.type.startsWith("capy.session")) ?? false;

const sessionSuffix = (chain?: Chain) =>
  startedInSession(chain) ? [muted("from the session")] : [];

const slackVerb = (event: EventView) =>
  event.text?.includes("?") ? "asked about it in" : "posted in";

type Phrase = (event: EventView, chain?: Chain) => PhraseSegment[];

const PHRASES: Readonly<Record<string, Phrase>> = {
  "linear.issue.created": () => [muted("created the ticket")],
  "linear.issue.moved": (event) => [
    muted("moved it to"),
    ink(event.data?.state),
  ],
  "capy.session.started": () => [muted("picked it up in a session")],
  "capy.session.finished": () => [muted("finished the session")],
  "github.pull_request.opened": (event, chain) => [
    muted("opened"),
    pullRequest(event),
    ...sessionSuffix(chain),
  ],
  "github.pull_request.approved": () => [muted("approved")],
  "github.pull_request.reviewed": (event) => [
    muted("reviewed"),
    pullRequest(event),
  ],
  "github.pull_request.changes_requested": (event) => [
    muted("requested changes on"),
    pullRequest(event),
  ],
  "github.pull_request.commented": (event) => [
    muted("commented on"),
    pullRequest(event),
  ],
  "github.pull_request.merged": (event) =>
    event.data?.base === undefined
      ? [muted("merged")]
      : [muted("merged into"), mono(event.data.base)],
  "slack.message.posted": (event) => [
    muted(slackVerb(event)),
    ink(prefixed("# ", event.data?.channel)),
  ],
  "vercel.deployment.succeeded": (event) => [
    muted("deployed"),
    ink(event.data?.project),
    muted("to"),
    ink(event.data?.target),
  ],
  "vercel.deployment.failed": (event) => [
    muted("failed to deploy"),
    ink(event.data?.project),
    muted("to"),
    ink(event.data?.target),
  ],
};

export const chainEventPhrase = (
  event: EventView,
  chain?: Chain
): PhraseSegment[] =>
  (PHRASES[event.type]?.(event, chain) ?? [muted(event.title)]).filter(
    (segment) => segment.text !== ""
  );
