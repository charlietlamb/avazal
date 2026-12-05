import type { FixtureEvent } from "../../../fixtures/fixture-event";
import { slackMessage } from "../slack-message";
import { AVAZAL_SLACK, slackTs } from "./events";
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
  const author = source.author ?? "ghost";
  const rootTs = slackTs(source.createdAt, source.number);
  const startedAt = Date.parse(source.createdAt);
  const replies = threadReplies
    ? source.commits.slice(0, MAX_REPLIES).map((commit, index) =>
        slackMessage(AVAZAL_SLACK, {
          author,
          ts: slackTs(
            source.createdAt,
            source.number * REPLY_SEQUENCE_STRIDE + index + 1
          ),
          occurredAt: startedAt + (index + 1) * REPLY_GAP_MS,
          text: strip(commit.message),
          threadTs: rootTs,
        })
      )
    : [];
  return [
    slackMessage(AVAZAL_SLACK, {
      author,
      ts: rootTs,
      occurredAt: startedAt,
      text: strip(`${source.title}\n${source.body}`),
    }),
    ...replies,
  ];
};
