import {
  RESCUE_WINDOW_DAYS,
  rescueCandidate,
} from "@avazal/mail/domain/spam-rescue";
import { Duration } from "effect";

export interface SpamCandidateRow {
  readonly known: boolean;
  readonly labels: readonly string[];
  readonly received_at: Date;
  readonly sender: string;
  readonly thread_id: string;
}

const RESCUE_WINDOW = Duration.days(RESCUE_WINDOW_DAYS);

export const rescueSince = (now: Date) =>
  new Date(now.getTime() - Duration.toMillis(RESCUE_WINDOW));

export const rescuedThreadIds = (
  candidates: readonly SpamCandidateRow[],
  now: Date
) =>
  candidates
    .filter((row) =>
      rescueCandidate(
        {
          labels: row.labels,
          receivedAt: new Date(row.received_at),
          sender: row.sender,
        },
        { now, contacts: new Set(row.known ? [row.sender] : []) }
      )
    )
    .map((row) => row.thread_id);
