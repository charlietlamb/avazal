import type { EventView } from "@/ledger/api/contract/event";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { checkItem, checksPhrase } from "@/ledger/features/timeline/check-list";
import { checkedSha } from "@/ledger/features/timeline/check-outcome";
import {
  ink,
  mono,
  muted,
  onto,
  type Phrase,
  prefixed,
} from "@/ledger/features/timeline/phrase-segment";
import { pushedCommits } from "@/ledger/features/timeline/pull-request-history";

const DEPLOY_VERB: Readonly<Record<string, string>> = {
  success: "deployed",
  failure: "failed to deploy",
  error: "failed to deploy",
  inactive: "retired",
};

const CHECKS_VERB: Readonly<Record<string, string>> = {
  success: "checks passed on",
  failure: "checks failed on",
  timed_out: "checks timed out on",
  cancelled: "checks were cancelled on",
  action_required: "checks need action on",
};

const number = (event: EventView) => ink(prefixed("#", event.data?.number));

const on =
  (verb: string, after: readonly string[] = []): Phrase =>
  (event) => [muted(verb), number(event), ...after.map(muted)];

const sessionSuffix = (events: readonly EventView[]) =>
  events.some((event) => event.type.startsWith("capy.session"))
    ? [muted("from the session")]
    : [];

const pushedVerb = (count: number | undefined) => {
  if (count === undefined) {
    return "pushed to";
  }
  return count === 1 ? "pushed 1 commit to" : `pushed ${count} commits to`;
};

export const GITHUB_PHRASES: Readonly<Record<string, Phrase>> = {
  "github.pull_request.opened": (event, events) => [
    ...on("opened pull request")(event, events),
    ...sessionSuffix(events),
  ],
  "github.pull_request.merged": (event) => [
    muted("merged"),
    number(event),
    ...onto("into", event.data?.base),
    ...onto("as", shortSha(event.data?.mergeCommitSha)),
  ],
  "github.pull_request.pushed": (event, events) =>
    on(pushedVerb(pushedCommits(event, events)))(event, events),
  "github.pull_request.closed": on("closed"),
  "github.pull_request.edited": on("edited"),
  "github.pull_request.reopened": on("reopened"),
  "github.pull_request.ready": on("marked", ["ready for review"]),
  "github.pull_request.review_requested": on("requested a review on"),
  "github.pull_request.review_request_removed": on(
    "withdrew a review request on"
  ),
  "github.issue.opened": on("opened issue"),
  "github.issue.closed": on("closed issue"),
  "github.issue.reopened": on("reopened issue"),
  "github.issue.labeled": on("labelled issue"),
  "github.issue.assigned": on("assigned issue"),
  "github.review.approved": on("approved"),
  "github.review.commented": on("reviewed"),
  "github.review.changes_requested": on("requested changes on"),
  "github.comment.created": on("commented on"),
  "github.commit.pushed": (event) => [
    muted("pushed"),
    mono(shortSha(event.data?.sha)),
    ...onto("to", event.data?.branch),
    muted(`· ${event.title}`),
  ],
  "github.deployment": (event) => [
    muted(
      DEPLOY_VERB[event.type.split(".").at(-1) ?? ""] ?? "started deploying"
    ),
    mono(shortSha(event.data?.sha)),
    ...onto("to", event.data?.environment, ink),
  ],
  "github.check_suite.completed": (event) => [
    muted(CHECKS_VERB[String(event.data?.conclusion)] ?? "ran checks on"),
    mono(shortSha(event.data?.sha)),
  ],
  "github.check_run.completed": (event) =>
    checksPhrase([checkItem(event)], checkedSha(event)),
};
