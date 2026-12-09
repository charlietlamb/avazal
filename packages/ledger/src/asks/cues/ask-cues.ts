import type { JsonPath } from "../../sources/generic/mapping";
import { LINEAR_APP_KIND } from "../../sources/source-kind";
import type { CueEvent } from "./addressees";
import { Addressing, type AskCue, NO_JUDGE } from "./ask-cue";
import {
  isGitHubCue,
  LINEAR_ISSUE_CUES,
  linearIssueActionable,
} from "./resolve-cues";

const path = (value: string) => value as JsonPath;

const authoredPull = (type: string): AskCue => ({
  type,
  on: "any",
  kind: "decide",
  reason: "pr",
  accepts: isGitHubCue,
  addressing: Addressing.Field({
    path: path("$.data.pullAuthor"),
    template: "{$}",
  }),
  selfTarget: true,
  judge: NO_JUDGE,
});

const activeIssue = ({ data, sourceKind }: CueEvent) =>
  sourceKind === LINEAR_APP_KIND &&
  typeof data.assigneeId === "string" &&
  data.assigneeId !== "" &&
  linearIssueActionable(data) === true;

const assignedIssue = (type: string): AskCue => ({
  type,
  on: "any",
  kind: "decide",
  reason: "issue",
  addressing: Addressing.Field({
    path: path("$.data.assigneeId"),
    template: "linear:user:{$}",
  }),
  accepts: activeIssue,
  selfTarget: true,
  judge: NO_JUDGE,
});

export const isLinearIntegrationIssue = (
  type: string,
  actor: string,
  sourceKind: string | undefined
) =>
  sourceKind === LINEAR_APP_KIND &&
  actor.startsWith("linear:app:") &&
  LINEAR_ISSUE_CUES.includes(type);

export const ASK_CUES: readonly AskCue[] = [
  {
    type: "slack.message.posted",
    on: "any",
    kind: "reply",
    reason: "mention",
    addressing: Addressing.Mentions({
      path: path("$.data.mentions"),
      template: "slack:user:{$root.data.teamId}:{$}",
    }),
    judge: { _tag: "filter", question: "asksAction" },
  },
  {
    type: "slack.message.posted",
    on: "reply",
    kind: "reply",
    reason: "thread",
    addressing: Addressing.RootAuthor(),
    judge: { _tag: "required", question: "asksAction" },
  },
  {
    type: "gmail.message.received",
    on: "any",
    kind: "reply",
    reason: "mention",
    addressing: Addressing.Field({
      path: path("$.data.addressee"),
      template: "{$}",
    }),
    judge: { _tag: "required", question: "asksAction" },
  },
  {
    type: "github.pull_request.review_requested",
    on: "any",
    kind: "decide",
    reason: "review",
    addressing: Addressing.Field({
      path: path("$.data.requestedReviewer"),
      template: "{$}",
    }),
    judge: NO_JUDGE,
  },
  authoredPull("github.pull_request.opened"),
  authoredPull("github.pull_request.reopened"),
  authoredPull("github.review.changes_requested"),
  ...LINEAR_ISSUE_CUES.map(assignedIssue),
];

export const THREAD_TYPES = ASK_CUES.filter((cue) => cue.on === "reply").map(
  (cue) => cue.type
);

export const askCuesFor = (type: string, reply: boolean) =>
  ASK_CUES.filter((cue) => cue.type === type && (cue.on === "any" || reply));
