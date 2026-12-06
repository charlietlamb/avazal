import { Effect } from "effect";
import { deploy } from "../harness/github-steps";
import { moveIssue } from "../harness/linear-steps";
import { say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { fixOpened, landed, type Parking, parkedOn } from "./parked";

const HOOLI: Parking = {
  asker: "maya",
  day: 7,
  in: "support",
  issue: "hooli",
  text: "Hooli's calendar sync duplicates every recurring event. Can we fix it before their launch?",
};

const INITECH: Parking = {
  asker: "ines",
  day: 8,
  in: "sales",
  issue: "initech",
  text: "Initech's invoice totals are a cent off on long orders. Can we fix the rounding before month end?",
};

const UMBRELLA: Parking = {
  asker: "priya",
  day: 9,
  in: "eng",
  issue: "umbrella",
  text: "Umbrella's admin dashboard loads blank since Monday. Can we fix it this sprint?",
};

export const hooliTold = (org: Org) =>
  Effect.gen(function* () {
    const { ask } = yield* parkedOn(org, HOOLI);
    yield* fixOpened(
      org,
      "dedupe",
      "hooli",
      "Skips recurring events the sync already wrote.",
      { day: 7, hour: 14 }
    );
    yield* landed(org, "dedupe", "hooli", { day: 8, hour: 10 });
    yield* deploy(org, "dedupe", { day: 8, hour: 11 });
    yield* say(
      org,
      "charlie",
      "Hooli: the sync fix is live, no more doubles.",
      {
        in: "support",
        at: { day: 8, hour: 15 },
        thread: ask,
      }
    );
    return ask.subject;
  });

export const hooliReopened = (org: Org) =>
  moveIssue(org, "hooli", "maya", "started", { day: 9, hour: 9 });

export const initechRollingOut = (org: Org) =>
  Effect.gen(function* () {
    const { ask } = yield* parkedOn(org, INITECH);
    yield* fixOpened(
      org,
      "rounding",
      "initech",
      "Rounds each invoice line before summing.",
      { day: 9, hour: 14 }
    );
    yield* landed(org, "rounding", "initech", { day: 10, hour: 10 });
    return ask.subject;
  });

export const umbrellaWontShip = (org: Org) =>
  Effect.gen(function* () {
    const { ask } = yield* parkedOn(org, UMBRELLA);
    yield* moveIssue(org, "umbrella", "dan", "canceled", { day: 10, hour: 12 });
    return ask.subject;
  });
