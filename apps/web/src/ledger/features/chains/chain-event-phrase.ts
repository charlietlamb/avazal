import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { channelOf } from "@/ledger/features/log/event-channel";
import { eventPerson } from "@/ledger/features/log/event-person";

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
const onto = (word: string, value: unknown) =>
  value === undefined ? [] : [muted(word), mono(value)];

const pullRequest = (event: EventView) =>
  ink(prefixed("#", event.data?.number));

const startedInSession = (chain?: Chain) =>
  chain?.items.some((event) => event.type.startsWith("capy.session")) ?? false;

const sessionSuffix = (chain?: Chain) =>
  startedInSession(chain) ? [muted("from the session")] : [];

const slackVerb = (event: EventView) => {
  if (event.data?.parent !== undefined) {
    return "replied in";
  }
  return event.text?.includes("?") ? "asked about it in" : "posted in";
};

const assigned = (event: EventView) => {
  const assignee = event.data?.assignee;
  if (assignee === undefined) {
    return [muted("unassigned it")];
  }
  return assignee === eventPerson(event)?.name
    ? [muted("took it")]
    : [muted("assigned it to"), ink(assignee)];
};

type Phrase = (event: EventView, chain?: Chain) => PhraseSegment[];

const onPullRequest =
  (verb: string): Phrase =>
  (event) => [muted(verb), pullRequest(event)];

const PHRASES: Readonly<Record<string, Phrase>> = {
  "linear.issue.created": () => [muted("created the ticket")],
  "linear.issue.moved": (event) => [
    muted("moved it to"),
    ink(event.data?.state),
  ],
  "linear.issue.assigned": assigned,
  "linear.comment.created": () => [muted("commented on the ticket")],
  "capy.session.started": () => [muted("picked it up in a session")],
  "capy.session.finished": () => [muted("finished the session")],
  "github.pull_request.opened": (event, chain) => [
    muted("opened"),
    pullRequest(event),
    ...sessionSuffix(chain),
  ],
  "github.pull_request.merged": (event) => [
    muted("merged"),
    pullRequest(event),
    ...onto("into", event.data?.base),
  ],
  "github.pull_request.closed": onPullRequest("closed"),
  "github.pull_request.edited": onPullRequest("edited"),
  "github.pull_request.pushed": onPullRequest("pushed to"),
  "github.pull_request.reopened": onPullRequest("reopened"),
  "github.issue.opened": onPullRequest("opened issue"),
  "github.issue.closed": onPullRequest("closed issue"),
  "github.review.approved": onPullRequest("approved"),
  "github.review.commented": onPullRequest("reviewed"),
  "github.review.changes_requested": onPullRequest("requested changes on"),
  "github.comment.created": onPullRequest("commented on"),
  "github.commit.pushed": (event) => [
    muted("pushed"),
    mono(shortSha(event.data?.sha)),
    ...onto("to", event.data?.branch),
    muted(`· ${event.title}`),
  ],
  "slack.message.posted": (event) => [
    muted(slackVerb(event)),
    ink(prefixed("# ", channelOf(event))),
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
