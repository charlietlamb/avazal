import { DateTime, Effect, Either, Record } from "effect";
import { askIdOf } from "../../../src/asks/ask-id";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { SubjectKey } from "../../../src/schema/envelope";
import { AskId } from "../../../src/schema/ids";
import type { Cause, InboxItem, Stage } from "../../../src/schema/inbox";
import { EventStore } from "../../../src/store/event-store";
import type { Roots, Scenario } from "../catalogue/scenario";
import { cast, everyone, type Who } from "../org/cast";
import { actorOf, asPerson } from "./actors";
import type { Org } from "./synthetic-org";

const STAGES: readonly Stage[] = ["needsYou", "waiting", "done"];
const HOUR_MS = 3_600_000;

export const accountOfRoot = (root: string) => {
  if (root.startsWith("github:")) {
    return "github";
  }
  return root.startsWith("linear:") ? "linear" : "slack";
};

export const OPEN_PR_LANE = "github.pull_request.opened";
export const ISSUE_LANE = "linear.issue";
export const changesLane = (reviewer: string) =>
  `github.review.changes_requested:${reviewer}`;

const lanesFor = (root: string, pullLanes: readonly (string | undefined)[]) => {
  switch (accountOfRoot(root)) {
    case "github":
      return pullLanes;
    case "linear":
      return [ISSUE_LANE];
    default:
      return [undefined];
  }
};

export const askOf = (org: Org, who: Who, root: string, lane?: string) =>
  AskId.make(
    askIdOf(org.id, root, actorOf(org, who, accountOfRoot(root)), lane)
  );

const CAUSES: {
  readonly [K in Cause["_tag"]]: (cause: Extract<Cause, { _tag: K }>) => string;
} = {
  asked: (cause) => `asked ${cause.event.type}`,
  resolved: (cause) => `resolved ${cause.by}`,
  finished: (cause) => `finished ${cause.news}`,
  reopened: () => "reopened",
  unlinked: (cause) => `unlinked ${cause.from.key}`,
};

const causeText = (cause: Cause | undefined) =>
  cause === undefined
    ? "none"
    : (CAUSES[cause._tag] as (found: Cause) => string)(cause);

const rootsBy = (org: Org, who: Who, roots: Roots) => {
  const pullLanes = [
    undefined,
    OPEN_PR_LANE,
    ...everyone.map((reviewer) =>
      changesLane(actorOf(org, reviewer, "github"))
    ),
  ];
  return new Map(
    Object.values(roots).flatMap((root) =>
      lanesFor(root, pullLanes).map(
        (lane) => [askOf(org, who, root, lane), root] as const
      )
    )
  );
};

const rowOf = (named: Map<string, string>) => (item: InboxItem) => ({
  root: named.get(item.ask) ?? item.ask,
  shownAs: item.shownAs,
  reason: item.reason,
  action: item.action,
  chain: item.chain?.key,
  cause: causeText(item.cause),
});

const listed = (org: Org, who: Who) =>
  Effect.flatMap(InboxStore, (store) =>
    Effect.forEach(STAGES, (group) =>
      Effect.map(
        store.list({ group, limit: 100 }),
        ({ items }) => [group, items] as const
      )
    )
  ).pipe(asPerson(org.id, who), Effect.orDie);

export const viewOf = (org: Org, who: Who, roots: Roots) => {
  const toRow = rowOf(rootsBy(org, who, roots));
  return Effect.map(listed(org, who), (groups) =>
    Object.fromEntries(
      groups.map(([group, items]) => [group, items.map(toRow)])
    )
  );
};

const stageAs = (org: Org, who: Who, ask: AskId) =>
  Effect.flatMap(InboxStore, (store) => Effect.either(store.get(ask))).pipe(
    asPerson(org.id, who),
    Effect.orDie,
    Effect.map(
      Either.match({
        onLeft: () => "absent",
        onRight: (found) => found.item.stage,
      })
    )
  );

export const detailsOf = (org: Org) =>
  Effect.forEach(everyone, (owner) =>
    Effect.flatMap(listed(org, owner), (groups) =>
      Effect.forEach(
        groups.flatMap(([, items]) => items),
        (item) =>
          Effect.forEach(everyone, (who) =>
            Effect.map(stageAs(org, who, item.ask), (stage) => ({
              owner,
              who,
              stage,
              listed: who === owner ? item.stage : "absent",
            }))
          )
      )
    )
  ).pipe(Effect.map((found) => found.flat(2)));

export const applyMarks = (org: Org, scenario: Scenario, roots: Roots) =>
  Effect.forEach(scenario.marks?.(roots) ?? [], ({ who, root, mark }) =>
    Effect.gen(function* () {
      const store = yield* InboxStore;
      const ask = askOf(org, who, root);
      if (typeof mark === "string") {
        return yield* store.mark({ ask, mark });
      }
      const until = DateTime.add(yield* DateTime.now, {
        millis: mark.snoozeHours * HOUR_MS,
      });
      return yield* store.mark({ ask, mark: "snoozed", until });
    }).pipe(asPerson(org.id, who), Effect.orDie)
  );

export const waitingOf = (org: Org, chain: string, roots: Roots) =>
  Effect.flatMap(EventStore, (store) =>
    store.work({ ref: SubjectKey.make(`linear:${chain}`), format: "concise" })
  ).pipe(
    asPerson(org.id, "charlie"),
    Effect.orDie,
    Effect.map(({ waiting }) => {
      const whoOf = Record.fromEntries(
        everyone.map((who) => [cast[who].person, who])
      );
      return waiting.map((row) => {
        const who = whoOf[row.addressee.person ?? ""];
        return {
          addressee: who ?? row.addressee.actor,
          root:
            who === undefined
              ? row.ask
              : (rootsBy(org, who, roots).get(row.ask) ?? row.ask),
        };
      });
    })
  );
