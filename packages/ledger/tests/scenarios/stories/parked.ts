import { Effect } from "effect";
import { merge, openPull } from "../harness/github-steps";
import { createIssue, moveIssue } from "../harness/linear-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import type { When } from "../harness/timeline";
import {
  type Channel,
  type Issue,
  issues,
  type Pull,
  type Who,
} from "../org/cast";

export interface Parking {
  readonly asker: Who;
  readonly day: number;
  readonly in: Channel;
  readonly issue: Issue;
  readonly text: string;
}

export const askedOn = (org: Org, parking: Parking) =>
  Effect.gen(function* () {
    const ask = yield* say(
      org,
      parking.asker,
      `${mention("charlie")} ${parking.text}`,
      { in: parking.in, at: { day: parking.day, hour: 9 } }
    );
    yield* createIssue(org, parking.issue, "dan", "dan", {
      day: parking.day,
      hour: 10,
    });
    return ask;
  });

export const parkedOn = (org: Org, parking: Parking) =>
  Effect.gen(function* () {
    const ask = yield* askedOn(org, parking);
    const answer = yield* say(
      org,
      "charlie",
      `Yes, Dan is on it in https://linear.app/avazal/issue/${issues[parking.issue].key}`,
      { in: parking.in, at: { day: parking.day, hour: 11 }, thread: ask }
    );
    return { ask, answer };
  });

export const fixOpened = (
  org: Org,
  pull: Pull,
  issue: Issue,
  summary: string,
  at: When
) => openPull(org, pull, "dan", `${summary}\n\nFixes ${issues[issue].key}`, at);

export const landed = (org: Org, pull: Pull, issue: Issue, at: When) =>
  Effect.zipRight(
    merge(org, pull, "dan", at),
    moveIssue(org, issue, "dan", "completed", { ...at, minute: 1 })
  );
