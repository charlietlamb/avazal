import type { SlackMessage } from "@avazal/slack/message";
import { Duration, Option } from "effect";

export const CLOCK_SKEW = Duration.minutes(5);
export const MILLIS_PER_SECOND = 1000;

export const notAfter = (message: SlackMessage, latestMillis: number) =>
  [message.ts, message.edited?.ts].every(
    (ts) => ts === undefined || Number(ts) * MILLIS_PER_SECOND <= latestMillis
  );

export const trustedImport = (
  message: SlackMessage,
  memberId: string,
  liveSince: Option.Option<Date>
) =>
  message.user === memberId ||
  Option.match(liveSince, {
    onNone: () => true,
    onSome: (since) => Number(message.ts) * MILLIS_PER_SECOND < since.getTime(),
  });

export const oldestTs = (messages: readonly SlackMessage[]) =>
  Option.fromNullable(
    messages.reduce<string | undefined>(
      (oldest, message) =>
        oldest === undefined || Number(message.ts) < Number(oldest)
          ? message.ts
          : oldest,
      undefined
    )
  );
