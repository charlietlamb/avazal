import { expect } from "bun:test";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import type { WorkspaceScope } from "@avazal/chat/repositories/chat-events";
import { replaceTaskRows } from "@avazal/chat/repositories/tasks/task-rows";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { Probability } from "@avazal/schema/ai/probability";
import {
  type ItemVerdict,
  itemListKey,
} from "@avazal/schema/ambient/triggers/item-list";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { whenOf } from "@avazal/schema/ambient/triggers/trigger";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import type { ItemMove } from "@avazal/schema/tasks/item-move";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";
import type { Shortlisted } from "../src/domain/triggers/item-match";
import { TriggerBacklogStoreLive } from "../src/repositories/trigger-backlog";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { LabelArrivalsLive } from "../src/services/assistant/label-arrivals";
import { AmbientLabels, AmbientLabelsLive } from "../src/services/labels";
import {
  type TriggerMatch,
  TriggerMatches,
} from "../src/services/trigger-matches";
import { arrivalWorld } from "./assistant/arrival-world";
import { owedTestLayer } from "./assistant/owed-test-layer";
import { label } from "./label-fixture";

const matches: TriggerMatch[] = [];

const live = Layer.merge(
  AmbientLabelsLive.pipe(
    Layer.provideMerge(Layer.merge(TriggerStoreLive, TriggerBacklogStoreLive)),
    Layer.provide(Layer.succeed(Billing, billingOff("tests"))),
    Layer.provideMerge(LabelArrivalsLive),
    Layer.provideMerge(owedTestLayer(50, []))
  ),
  Layer.succeed(
    TriggerMatches,
    TriggerMatches.of({
      onMatch: (match) =>
        Effect.sync(() => {
          matches.push(match);
        }),
    })
  )
);

const TODO = ExternalId.make("F0TODO");
const OTHER = ExternalId.make("F0OTHER");
const DESKTOP = "Fix the login redirect on desktop";
const MOBILE = "Fix the login redirect on mobile";
const PARITY = "Write the parity report";
const LONG_DONE = "Ship billing page";
const DOCS = "Write onboarding docs";

const row = (
  itemId: string,
  title: string,
  { done = false, updatedAt = new Date() } = {}
): TaskRow => ({
  itemId,
  title,
  assigneeIds: [],
  creatorId: null,
  status: null,
  done,
  commentCount: 0,
  updatedAt,
});

const seedList = (
  scope: WorkspaceScope,
  fileId: ExternalId,
  rows: readonly TaskRow[]
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    yield* replaceTaskRows(
      db,
      sealed,
      scope,
      fileId,
      (before) => Option.some({ change: { before, after: rows }, events: [] }),
      new Date()
    );
  });

const watching = (owner: Member, conversationId: ConversationId) =>
  Effect.flatMap(TriggerStore, (store) =>
    store.insert(
      owner,
      {
        name: "Keep todos current",
        scope: "personal",
        when: whenOf({
          _tag: "Message",
          events: ANY,
          conditions: [
            {
              fieldId: "item",
              op: {
                _tag: "Is",
                values: [itemListKey({ conversationId, listId: TODO })],
              },
            },
          ],
        }),
        routes: [
          { _tag: "List", conversationId, listId: TODO, action: "update" },
        ],
        agent: { _tag: "Avazal" },
        prompt: "Update its status to reflect this.",
      },
      true
    )
  );

type Judged = Readonly<Record<string, readonly [ItemMove, number]>>;

const verdictsOf = (
  shortlisted: readonly Shortlisted[],
  judged: Judged
): readonly ItemVerdict[] =>
  shortlisted.flatMap(({ id, list, title }) => {
    const found = judged[title];
    return found === undefined
      ? []
      : [
          {
            id,
            list,
            title,
            about: Probability.make(0.99),
            move: found[0],
            moveP: Probability.make(found[1]),
          },
        ];
  });

const world = (slug: string) =>
  Effect.gen(function* () {
    const w = yield* arrivalWorld(slug, 1);
    yield* w.open("C0TEAM", "channel", [w.external(0)]);
    const [owner] = w.people;
    if (owner === undefined) {
      return yield* Effect.die("the world has an owner");
    }
    const said = yield* w.say("C0TEAM", w.external(0), "seed");
    const conversationId = said.ref.conversationId as ConversationId;
    const scope = {
      organizationId: w.organizationId,
      workspaceId: w.workspaceId,
    };
    yield* seedList(scope, TODO, [
      row("Rec0DESKTOP", DESKTOP),
      row("Rec0MOBILE", MOBILE),
      row("Rec0PARITY", PARITY, { done: true }),
      row("Rec0BILLING", LONG_DONE, { done: true, updatedAt: new Date(0) }),
    ]);
    yield* seedList(scope, OTHER, [row("Rec0DOCS", DOCS)]);
    const trigger = yield* watching(owner, conversationId);
    const labels = yield* AmbientLabels;
    const shortlistFor = (text: string) =>
      Effect.gen(function* () {
        const message = yield* w.say("C0TEAM", w.external(0), text);
        const items = yield* labels.items(w.organizationId, [trigger], {
          message: message.ref,
          text,
          urls: [],
        });
        return { message, items };
      });
    const record = (text: string, judged: Judged) =>
      Effect.gen(function* () {
        const { message, items } = yield* shortlistFor(text);
        matches.length = 0;
        const fired = yield* labels.record({
          organizationId: w.organizationId,
          label: label({ message: message.ref, type: "other" }),
          answers: {
            messageType: { other: Probability.make(0.9) },
            about: {},
            items: verdictsOf(items, judged),
          },
          text,
          threadId: null,
          candidates: { triggers: [trigger], topics: [], prompts: [] },
          facts: {
            events: ["message"],
            mentioned: [],
            where: [{ id: conversationId, label: "team" }],
            from: [],
          },
        });
        return {
          fired: fired.map(({ id }) => id),
          moved: (matches[0]?.score?.items ?? []).map(
            ({ title, move, ask }) =>
              `${title}: ${move}${ask === true ? " (ask)" : ""}`
          ),
        };
      });
    return { record, shortlistFor, trigger };
  });

it.live(live, 120_000)("trigger items", (it) => {
  it.effect(
    "TI-01 the shortlist holds open and done items of the watched list only, even a done item Slack never stamped",
    () =>
      Effect.gen(function* () {
        const { shortlistFor } = yield* world("ti-shortlist");
        const { items } = yield* shortlistFor(
          "Fixed the login redirect on desktop, mobile still open"
        );
        const titles = items.map(({ title }) => title);
        expect(titles.slice(0, 2).toSorted()).toEqual([DESKTOP, MOBILE]);
        expect(titles).toContain(PARITY);
        expect(titles).toContain(LONG_DONE);
        expect(titles).not.toContain(DOCS);
      })
  );

  it.effect(
    "TI-02 the model's judgment picks the todo and direction, not the words",
    () =>
      Effect.gen(function* () {
        const { record, trigger } = yield* world("ti-judged");
        expect(
          yield* record(
            "Fixed the login redirect on desktop, mobile still open",
            { [DESKTOP]: ["done", 0.95], [MOBILE]: ["none", 0.9] }
          )
        ).toEqual({ fired: [trigger.id], moved: [`${DESKTOP}: done`] });
        expect(
          yield* record("The login redirect on mobile is NOT fixed yet", {
            [MOBILE]: ["none", 0.97],
          })
        ).toEqual({ fired: [], moved: [] });
        expect(
          yield* record("Write the parity report again, it's stale", {
            [PARITY]: ["reopen", 0.93],
          })
        ).toEqual({ fired: [trigger.id], moved: [`${PARITY}: reopen`] });
      })
  );

  it.effect("TI-03 one message moves two todos at once", () =>
    Effect.gen(function* () {
      const { record, trigger } = yield* world("ti-two");
      expect(
        yield* record(
          "Desktop login redirect is fixed; mobile is blocked on the SDK update",
          { [DESKTOP]: ["done", 0.96], [MOBILE]: ["blocked", 0.91] }
        )
      ).toEqual({
        fired: [trigger.id],
        moved: [`${DESKTOP}: done`, `${MOBILE}: blocked`],
      });
    })
  );

  it.effect(
    "TI-05 a message that could mean either look-alike todo fires once and asks about both",
    () =>
      Effect.gen(function* () {
        const { record, trigger } = yield* world("ti-ask");
        expect(
          yield* record("Fixed the login redirect", {
            [DESKTOP]: ["done", 0.92],
            [MOBILE]: ["done", 0.9],
          })
        ).toEqual({
          fired: [trigger.id],
          moved: [`${DESKTOP}: done (ask)`, `${MOBILE}: done (ask)`],
        });
      })
  );

  it.effect(
    "TI-04 a judgment below the sensitivity's confidence bar fires nothing",
    () =>
      Effect.gen(function* () {
        const { record } = yield* world("ti-unsure");
        expect(
          yield* record("desktop redirect might be ok now?", {
            [DESKTOP]: ["done", 0.6],
          })
        ).toEqual({ fired: [], moved: [] });
      })
  );
});
