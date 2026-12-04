import type { FixtureEvent } from "../../../fixtures/fixture-event";
import { slackMessage, slackTs } from "./events";
import type { SourcePlan } from "./plan";
import { stripReferences } from "./strip";

const MAX_REPLIES = 8;
const REPLY_GAP_MS = 60_000;
const REPLY_SEQUENCE_STRIDE = 100;

export const threadEvents = (
  { source, targets }: SourcePlan,
  threadReplies: boolean
): FixtureEvent[] => {
  const strip = (value: string) => stripReferences(value, targets);
  const rootTs = slackTs(source.createdAt, source.number);
  const startedAt = Date.parse(source.createdAt);
  const replies = threadReplies
    ? source.commits
        .slice(0, MAX_REPLIES)
        .map((commit, index) =>
          slackMessage(
            "replied",
            source.author,
            slackTs(
              source.createdAt,
              source.number * REPLY_SEQUENCE_STRIDE + index + 1
            ),
            startedAt + (index + 1) * REPLY_GAP_MS,
            strip(commit.message),
            rootTs
          )
        )
    : [];
  return [
    slackMessage(
      "posted",
      source.author,
      rootTs,
      startedAt,
      strip(`${source.title}\n${source.body}`)
    ),
    ...replies,
  ];
};
