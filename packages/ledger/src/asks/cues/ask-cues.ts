import type { JsonPath } from "../../sources/generic/mapping";
import { Addressing, type AskCue, NO_JUDGE } from "./ask-cue";

const path = (value: string) => value as JsonPath;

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
];

export const THREAD_TYPES = ASK_CUES.filter((cue) => cue.on === "reply").map(
  (cue) => cue.type
);

export const askCuesFor = (type: string, reply: boolean) =>
  ASK_CUES.filter((cue) => cue.type === type && (cue.on === "any" || reply));
