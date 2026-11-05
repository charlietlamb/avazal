import type { SlackMessage } from "@avazal/slack/message";
import { compareTs, tsToDate } from "@avazal/slack/ts";
import { Duration, Option } from "effect";

export const CLOCK_SKEW = Duration.minutes(5);

const millisOf = (ts: string) => tsToDate(ts).getTime();

export const notAfter = (message: SlackMessage, latestMillis: number) =>
  [message.ts, message.edited?.ts].every(
    (ts) => ts === undefined || millisOf(ts) <= latestMillis
  );

export const trustedImport = (
  message: SlackMessage,
  memberId: string,
  liveSince: Option.Option<Date>
) =>
  message.user === memberId ||
  Option.match(liveSince, {
    onNone: () => true,
    onSome: (since) => millisOf(message.ts) < since.getTime(),
  });

export const oldestTs = (messages: readonly SlackMessage[]) =>
  Option.fromNullable(
    messages.reduce<string | undefined>(
      (oldest, message) =>
        oldest === undefined || compareTs(message.ts, oldest) < 0
          ? message.ts
          : oldest,
      undefined
    )
  );
