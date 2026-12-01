import { expect } from "bun:test";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import type { WorkspaceScope } from "@avazal/chat/repositories/chat-events";
import { replaceTaskRows } from "@avazal/chat/repositories/tasks/task-rows";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";
import { TriggerBacklogStoreLive } from "../src/repositories/trigger-backlog";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { LabelArrivalsLive } from "../src/services/assistant/label-arrivals";
import { AmbientLabels, AmbientLabelsLive } from "../src/services/labels";
import { arrivalWorld } from "./assistant/arrival-world";
import { owedTestLayer } from "./assistant/owed-test-layer";
import { label } from "./label-fixture";

const live = AmbientLabelsLive.pipe(
  Layer.provideMerge(Layer.merge(TriggerStoreLive, TriggerBacklogStoreLive)),
  Layer.provide(Layer.succeed(Billing, billingOff("tests"))),
  Layer.provideMerge(LabelArrivalsLive),
  Layer.provideMerge(owedTestLayer(50, []))
);

const TODO = ExternalId.make("F0TODO");
const OTHER = ExternalId.make("F0OTHER");

const row = (itemId: string, title: string, done = false): TaskRow => ({
  itemId,
  title,
  assigneeIds: [],
  creatorId: null,
  status: null,
  done,
  commentCount: 0,
  updatedAt: new Date(0),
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
        when: {
          _tag: "Message",
          conditions: [
            {
              fieldId: "item",
              op: {
                _tag: "Is",
                values: [itemListKey({ conversationId, listId: TODO })],
              },
            },
          ],
        },
        routes: [
          { _tag: "List", conversationId, listId: TODO, action: "update" },
        ],
        agent: { _tag: "Avazal" },
        prompt: "Update its status to reflect this.",
      },
      true
    )
  );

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
      row("Rec0EXPORT", "Fix export button"),
      row("Rec0BILLING", "Ship billing page", true),
    ]);
    yield* seedList(scope, OTHER, [row("Rec0DOCS", "Write onboarding docs")]);
    const trigger = yield* watching(owner, conversationId);
    const record = (text: string) =>
      Effect.gen(function* () {
        const message = yield* w.say("C0TEAM", w.external(0), text);
        const labels = yield* AmbientLabels;
        return yield* labels.record({
          organizationId: w.organizationId,
          label: label({ message: message.ref, type: "other" }),
          text,
          threadId: null,
          candidates: { triggers: [trigger], topics: [] },
          facts: { where: [{ id: conversationId, label: "team" }], from: [] },
        });
      });
    return { conversationId, record, trigger };
  });

const ids = (matched: readonly Trigger[]) => matched.map(({ id }) => id);

it.live(live, 120_000)("trigger items", (it) => {
  it.effect(
    "IM-07 only a message about an open item in the watched list fires the trigger",
    () =>
      Effect.gen(function* () {
        const { record, trigger } = yield* world("ti-match");
        expect(ids(yield* record("Fixed the export button just now"))).toEqual([
          trigger.id,
        ]);
        expect(ids(yield* record("Anyone up for lunch?"))).toEqual([]);
        expect(ids(yield* record("The billing page shipped"))).toEqual([]);
        expect(ids(yield* record("Wrote the onboarding docs"))).toEqual([]);
      })
  );
});
