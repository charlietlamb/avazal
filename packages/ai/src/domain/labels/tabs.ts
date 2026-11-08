import type {
  Probability,
  SenderOverride,
  StoredTab,
  Tab,
} from "@avazal/schema/mail/ai";
import { Duration } from "effect";

export const NEEDS_REPLY_THRESHOLD = 0.65;
export const AUTOMATED_AT_MOST = 0.3;
const WAITING_AFTER = Duration.days(2);
const WAITING_UNTIL = Duration.days(30);

export const waitingSince = (now: Date) =>
  new Date(now.getTime() - Duration.toMillis(WAITING_UNTIL));

export interface StoredTabInput {
  readonly automated: boolean;
  readonly deliveryReport: boolean;
  readonly fromPerson: Probability | null;
  readonly needsReply: Probability | null;
  readonly override: SenderOverride | null;
}

const overrideTab = (override: SenderOverride): StoredTab =>
  override._tag === "Move" ? override.tab : "updates";

const answersTab = (
  fromPerson: Probability | null,
  needsReply: Probability | null
): StoredTab => {
  if (fromPerson === null) {
    return "other";
  }
  if (fromPerson <= AUTOMATED_AT_MOST) {
    return "updates";
  }
  if (needsReply !== null && needsReply >= NEEDS_REPLY_THRESHOLD) {
    return "needs_reply";
  }
  return "other";
};

export const storedTab = (input: StoredTabInput): StoredTab => {
  if (input.deliveryReport) {
    return "other";
  }
  if (input.override !== null) {
    return overrideTab(input.override);
  }
  if (input.automated) {
    return "updates";
  }
  return answersTab(input.fromPerson, input.needsReply);
};

export interface ThreadTabInput {
  readonly latestInboundTab: StoredTab | null;
  readonly now: Date;
  readonly override: SenderOverride | null;
  readonly ownerSentLastAt: Date | null;
}

export const threadTab = (input: ThreadTabInput): Tab | null => {
  if (input.override?._tag === "SkipInbox") {
    return null;
  }
  if (input.override?._tag === "Move") {
    return input.override.tab;
  }
  if (input.ownerSentLastAt !== null) {
    const waitedMillis = input.now.getTime() - input.ownerSentLastAt.getTime();
    const waiting =
      waitedMillis > Duration.toMillis(WAITING_AFTER) &&
      waitedMillis <= Duration.toMillis(WAITING_UNTIL);
    return waiting ? "waiting" : "other";
  }
  return input.latestInboundTab ?? "other";
};
