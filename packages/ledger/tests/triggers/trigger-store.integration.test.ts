import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import {
  type Context,
  Effect,
  Layer,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { FireId, OrganizationId, PersonId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { LedgerTriggerDraft, LedgerWhen } from "../../src/schema/trigger";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { hashedId } from "../../src/store/event-version";
import { Viewer } from "../../src/store/viewer";
import { requeueDead } from "../../src/sweeper/sweep-repository";
import { triggerEvents, usesEventMatcher } from "../../src/triggers/catalogue";
import { EVALUATE_DESTINATION } from "../../src/triggers/destinations";
import {
  SemanticTrigger,
  SemanticTriggerOff,
} from "../../src/triggers/semantic-trigger";
import { INTERRUPTED } from "../../src/triggers/store/fires-repository";
import { TriggerStoreLive } from "../../src/triggers/store/trigger-store-live";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  installWorkspace,
  message,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { execute, rows, setSourceEnabled } from "../support/test-store";
import {
  arm,
  botIn,
  botLeaves,
  fired,
  makeTriggerLayer,
  match,
  mentioning,
  OWNER_USER,
  senderLayer,
  shipped,
  triggerEventConfig,
} from "./trigger-support";

const WORK_ID = /^wrk_/;

const configuredJudge = Layer.succeed(SemanticTrigger, {
  available: true,
  evaluate: () => Effect.dieMessage("The trigger API must not call the judge"),
});

const makeStoreLayer = (
  enabled: boolean | undefined,
  judge = SemanticTriggerOff
) =>
  TriggerStoreLive.pipe(
    Layer.provide(GmailFeedNone),
    Layer.provide(triggerEventConfig(enabled)),
    Layer.provide(Layer.merge(senderLayer, judge)),
    Layer.provideMerge(makeTriggerLayer(enabled))
  );

const storeLayer = makeStoreLayer(false, configuredJudge);

const as =
  (org: string, user = OWNER_USER) =>
  <A, E, R>(call: Effect.Effect<A, E, R>) =>
    Effect.provideService(call, Viewer, {
      orgId: OrganizationId.make(org),
      principal: user,
      person: PersonId.make(personOf(user)),
    });

const production = (patch: object = {}): LedgerWhen =>
  Schema.decodeUnknownSync(LedgerWhen)({
    sources: [
      {
        _tag: "Github",
        deployments: { _tag: "Only", values: ["production"] },
        chain: { linearLabels: { _tag: "Only", values: ["customer issue"] } },
        repositories: { _tag: "Any" },
        branches: { _tag: "Any" },
        ...patch,
      },
    ],
  });

const draft = (patch: object = {}, note: object = {}) =>
  Schema.decodeUnknownSync(LedgerTriggerDraft)({
    name: "Customer issue shipped",
    scope: "personal",
    when: production(patch),
    prompt: "Update the customer it's fixed.",
    routes: [{ _tag: "Me" }],
    ...note,
  });

const slackWhen = (channel: string) =>
  Schema.decodeUnknownSync(LedgerWhen)({
    sources: [
      {
        _tag: "Message",
        events: { _tag: "Only", values: ["message"] },
        conditions: [
          { fieldId: "where", op: { _tag: "Is", values: [channel] } },
        ],
      },
    ],
  });

const store = <A, E>(
  use: (
    triggers: Context.Tag.Service<typeof TriggerStore>
  ) => Effect.Effect<A, E, Viewer>,
  org: string,
  user?: string
) => Effect.flatMap(TriggerStore, (triggers) => as(org, user)(use(triggers)));

const at =
  (iso: string) =>
  <A, E, R>(call: Effect.Effect<A, E, R>) =>
    Effect.provide(
      Effect.zipRight(TestClock.setTime(Date.parse(iso)), call),
      TestContext.TestContext
    );

it.live(storeLayer)("trigger store", (test) => {
  test.effect(
    "a trigger is created on, listed, toggled, edited and deleted",
    () =>
      Effect.gen(function* () {
        const org = "org_store_crud";
        const created = yield* store((s) => s.create(draft()), org);
        expect(created).toMatchObject({
          name: "Customer issue shipped",
          enabled: true,
          lastRunAt: null,
          ownerId: personOf(OWNER_USER),
        });
        expect(created.enabledAt).not.toBeNull();
        expect((yield* store((s) => s.list, org)).map(({ id }) => id)).toEqual([
          created.id,
        ]);

        const off = yield* store(
          (s) => s.update({ id: created.id, enabled: false }),
          org
        );
        expect(off).toMatchObject({ enabled: false, enabledAt: null });
        const on = yield* store(
          (s) =>
            s.update({
              id: created.id,
              enabled: true,
              draft: { ...draft(), prompt: "Tell them it's live." },
            }),
          org
        );
        expect(on).toMatchObject({
          enabled: true,
          prompt: "Tell them it's live.",
        });
        expect(on.enabledAt).not.toBeNull();

        const stranger = yield* Effect.flip(
          store((s) => s.get(created.id), org, "usr_maya")
        );
        expect(stranger._tag).toBe("TriggerNotFound");
        expect(yield* store((s) => s.list, org, "usr_maya")).toEqual([]);

        yield* store((s) => s.remove(created.id), org);
        const gone = yield* Effect.flip(store((s) => s.get(created.id), org));
        expect(gone._tag).toBe("TriggerNotFound");
      })
  );

  test.effect("rollback preserves rules it cannot evaluate", () =>
    Effect.gen(function* () {
      const org = "org_store_rollback";
      const condition = "Only after the production swap completed.";
      yield* arm(org, { note: { condition } });
      const [trigger] = yield* store((s) => s.list, org);
      if (trigger === undefined) {
        return yield* Effect.dieMessage("Expected an activation rule");
      }
      const { id } = trigger;
      const catalog = yield* Effect.map(TriggerStore, (s) => ({
        semanticConditions: s.semanticConditions,
        events: triggerEvents(s.eventTriggers),
      }));
      expect(catalog.semanticConditions).toBe(false);
      expect(
        catalog.events
          .filter(({ provider }) => provider === "slack")
          .map(({ pick, ready }) => ({ pick, ready }))
      ).toEqual([
        { pick: "messages.message", ready: false },
        { pick: "messages.reply", ready: false },
      ]);
      const slack = yield* Effect.flip(
        store((s) => s.create(draft({}, { when: slackWhen("CROLLBACK") })), org)
      );
      expect(slack._tag).toBe("TriggerUnsupported");
      const slackOrg = "org_store_staged_slack";
      const workspace = yield* installWorkspace(slackOrg, {
        userId: OWNER_USER,
      });
      const channel = uniqueId("C");
      yield* chooseChannel(workspace, channel);
      const slackDraft = draft({}, { when: slackWhen(channel) });
      yield* arm(slackOrg, { note: { when: slackDraft.when } });
      const now = yield* nowMillis;
      yield* deliver(
        workspace,
        message(channel, slackTs(now, 0), "Release completed"),
        { nowMillis: now }
      );
      yield* drain;
      expect(yield* match(slackOrg)).toBe(0);
      expect(yield* fired(slackOrg)).toEqual([]);
      const [staged] = yield* store((s) => s.list, slackOrg);
      if (staged === undefined) {
        return yield* Effect.dieMessage("Expected a staged Slack rule");
      }
      const editSlack = yield* Effect.flip(
        store((s) => s.update({ id: staged.id, draft: slackDraft }), slackOrg)
      );
      expect(editSlack._tag).toBe("TriggerUnsupported");
      yield* store(
        (s) => s.update({ id: staged.id, enabled: false }),
        slackOrg
      );
      const armSlack = yield* Effect.flip(
        store((s) => s.update({ id: staged.id, enabled: true }), slackOrg)
      );
      expect(armSlack._tag).toBe("TriggerUnsupported");
      const edited = yield* Effect.flip(
        store((s) => s.update({ id, draft: draft() }), org)
      );
      expect(edited._tag).toBe("TriggerUnsupported");
      yield* store((s) => s.update({ id, enabled: false }), org);
      const rearmed = yield* Effect.flip(
        store((s) => s.update({ id, enabled: true }), org)
      );
      expect(rearmed._tag).toBe("TriggerUnsupported");
      expect(yield* store((s) => s.get(id), org)).toMatchObject({
        enabled: false,
        condition,
      });
    })
  );

  test.effect(
    "events the Ledger can't evaluate yet are refused with a hint",
    () =>
      Effect.gen(function* () {
        const refused = yield* Effect.flip(
          store(
            (s) =>
              s.create(
                draft({
                  pullRequests: { _tag: "Only", values: ["review_requested"] },
                })
              ),
            "org_store_refused"
          )
        );
        expect(refused).toMatchObject({
          _tag: "TriggerUnsupported",
          problems: ["Pull request events aren't available in the Ledger yet."],
        });
        expect(yield* store((s) => s.list, "org_store_refused")).toEqual([]);
      })
  );

  test.effect(
    "the composer offers every public channel, including ones the bot isn't in",
    () =>
      Effect.gen(function* () {
        const org = "org_store_channels";
        const [team, eng] = yield* botIn(org, "team", "eng");
        const teamId = team?.id ?? "";
        const engId = eng?.id ?? "";
        expect(yield* store((s) => s.channels, org)).toEqual(
          expect.arrayContaining([
            { id: engId, name: "eng" },
            { id: teamId, name: "team" },
          ])
        );

        const posting = mentioning([{ id: teamId, name: "team" }]);
        const created = yield* store((s) => s.create(draft({}, posting)), org);
        expect(created.refs).toEqual([
          expect.objectContaining({ kind: "channel", id: teamId }),
        ]);

        const elsewhere = yield* store(
          (s) =>
            s.create(
              draft(
                {},
                mentioning([
                  { id: teamId, name: "team" },
                  { id: "CNOWHERE", name: "nowhere" },
                ])
              )
            ),
          org
        );
        expect(elsewhere.refs).toHaveLength(2);

        yield* botLeaves({ id: teamId, name: "team" });
        expect(yield* store((s) => s.channels, org)).toEqual(
          expect.arrayContaining([
            { id: engId, name: "eng" },
            { id: teamId, name: "team" },
          ])
        );
        expect(
          yield* store(
            (s) => s.update({ id: created.id, draft: draft({}, posting) }),
            org
          )
        ).toMatchObject({ id: created.id });
        expect(yield* store((s) => s.list, org)).toHaveLength(2);
      })
  );

  test.effect(
    "a channel run names its channel, and a maybe-sent post can't be retried",
    () =>
      Effect.gen(function* () {
        const org = "org_store_channel_runs";
        const [team] = yield* botIn(org, "team");
        const teamId = team?.id ?? "";
        const trigger = yield* store(
          (s) =>
            s.create(draft({}, mentioning([{ id: teamId, name: "team" }]))),
          org
        );
        yield* execute(
          sql`update ledger.triggers set enabled_at = '2026-11-01T00:00:00Z' where org_id = ${org}`
        );
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        yield* execute(
          sql`update ledger.fires set state = 'done', outcome = 'unknown', reason = 'slack_unreachable', settled_at = now(), destination = ${teamId} where org_id = ${org}`
        );
        const [maybeSent] = yield* store(
          (s) => s.runs({ triggerId: trigger.id }),
          org
        );
        expect(maybeSent).toMatchObject({
          destination: { _tag: "Channel", id: teamId, name: "team" },
          status: "unknown",
        });
        const refused = yield* Effect.flip(
          store((s) => s.retry(FireId.make(maybeSent?.id ?? "")), org)
        );
        expect(refused._tag).toBe("RunNotRetryable");
      })
  );

  test.effect(
    "preview finds the chains it would have fired for and writes nothing",
    () =>
      Effect.gen(function* () {
        const org = "org_store_preview";
        yield* shipped(org);
        const past = yield* at("2026-12-07T12:00:00Z")(
          store((s) => s.preview(production()), org)
        );
        expect(past.items).toHaveLength(1);
        expect(past.items[0]?.chain.id).toMatch(WORK_ID);
        expect(
          (yield* at("2026-12-07T12:00:00Z")(
            store(
              (s) =>
                s.preview(
                  production({
                    chain: {
                      linearLabels: { _tag: "Only", values: ["billing"] },
                    },
                  })
                ),
              org
            )
          )).items
        ).toEqual([]);
        expect(
          (yield* at("2026-12-30T12:00:00Z")(
            store((s) => s.preview(production()), org)
          )).items
        ).toEqual([]);
        expect(yield* fired(org)).toEqual([]);
      })
  );

  test.effect(
    "a run that wasn't sent shows its reason and can be retried once",
    () =>
      Effect.gen(function* () {
        const org = "org_store_runs";
        const trigger = yield* store((s) => s.create(draft()), org);
        yield* execute(
          sql`update ledger.triggers set enabled_at = '2026-11-01T00:00:00Z' where org_id = ${org}`
        );
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        const [pending] = yield* store((s) => s.runs({}), org);
        expect(pending).toMatchObject({
          triggerId: trigger.id,
          status: "pending",
          reason: null,
          settledAt: null,
        });
        const id = FireId.make(pending?.id ?? "");
        const early = yield* Effect.flip(store((s) => s.retry(id), org));
        expect(early._tag).toBe("RunNotRetryable");

        yield* execute(
          sql`update ledger.fires set state = 'done', outcome = 'not_sent', reason = 'no_slack_connection', settled_at = now() where org_id = ${org}`
        );
        const [failed] = yield* store(
          (s) => s.runs({ triggerId: trigger.id }),
          org
        );
        expect(failed).toMatchObject({
          status: "not_sent",
          reason: "no_slack_connection",
        });
        expect(
          (yield* store((s) => s.get(trigger.id), org)).lastRunAt
        ).not.toBeNull();

        const retried = yield* store((s) => s.retry(id), org);
        expect(retried).toMatchObject({
          status: "pending",
          reason: null,
          settledAt: null,
        });
        expect(yield* store((s) => s.runs({}), org, "usr_maya")).toEqual([]);
        const theirs = yield* Effect.flip(
          store((s) => s.retry(id), org, "usr_maya")
        );
        expect(theirs._tag).toBe("RunNotFound");
      })
  );

  test.effect(
    "a run the turn held is kept but left out of runs and the last run",
    () =>
      Effect.gen(function* () {
        const org = "org_store_held";
        const trigger = yield* store((s) => s.create(draft()), org);
        yield* execute(
          sql`update ledger.triggers set enabled_at = '2026-11-01T00:00:00Z' where org_id = ${org}`
        );
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        yield* execute(
          sql`update ledger.fires set state = 'done', outcome = 'held', reason = 'not a swap', settled_at = now() where org_id = ${org}`
        );
        expect(yield* store((s) => s.runs({}), org)).toEqual([]);
        expect(
          (yield* store((s) => s.get(trigger.id), org)).lastRunAt
        ).toBeNull();
      })
  );

  test.effect(
    "a DM Slack may have delivered can't be retried, so it is never sent twice",
    () =>
      Effect.gen(function* () {
        const org = "org_store_unknown";
        const trigger = yield* store((s) => s.create(draft()), org);
        yield* execute(
          sql`update ledger.triggers set enabled_at = '2026-11-01T00:00:00Z' where org_id = ${org}`
        );
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        yield* execute(
          sql`update ledger.fires set state = 'done', outcome = 'unknown', reason = 'slack_unreachable', settled_at = now() where org_id = ${org}`
        );
        const [maybeSent] = yield* store(
          (s) => s.runs({ triggerId: trigger.id }),
          org
        );
        expect(maybeSent).toMatchObject({
          status: "unknown",
          reason: "slack_unreachable",
        });
        const id = FireId.make(maybeSent?.id ?? "");
        const refused = yield* Effect.flip(store((s) => s.retry(id), org));
        expect(refused._tag).toBe("RunNotRetryable");
        expect(yield* store((s) => s.runs({}), org)).toEqual([
          expect.objectContaining({ id, status: "unknown" }),
        ]);
      })
  );

  test.effect(
    "a dead-lettered send that may have reached Slack is neither retried nor replayed",
    () =>
      Effect.gen(function* () {
        const org = "org_store_dead_unknown";
        const trigger = yield* store((s) => s.create(draft()), org);
        yield* execute(
          sql`update ledger.triggers set enabled_at = '2026-11-01T00:00:00Z' where org_id = ${org}`
        );
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        yield* execute(
          sql`update ledger.fires set state = 'failed', outcome = 'unknown', reason = 'attempts', attempts = 5 where org_id = ${org}`
        );
        const [dead] = yield* store(
          (s) => s.runs({ triggerId: trigger.id }),
          org
        );
        expect(dead).toMatchObject({ status: "unknown", reason: INTERRUPTED });
        const refused = yield* Effect.flip(
          store((s) => s.retry(FireId.make(dead?.id ?? "")), org)
        );
        expect(refused._tag).toBe("RunNotRetryable");
        const replayed = yield* Effect.flatMap(LedgerDatabase, (db) =>
          Effect.promise(() => requeueDead(db, "fires", org, 5))
        );
        expect(replayed).toBe(0);
      })
  );
});

it.live(makeStoreLayer(undefined))(
  "trigger store with default event config and no judge",
  (test) => {
    test.effect(
      "exposes explicit Slack sources but cannot arm an unavailable condition",
      () =>
        Effect.gen(function* () {
          const org = "org_store_no_judge";
          const catalog = yield* Effect.map(TriggerStore, (s) => ({
            semanticConditions: s.semanticConditions,
            events: triggerEvents(s.eventTriggers),
          }));
          expect(catalog.semanticConditions).toBe(false);
          expect(
            catalog.events.filter(({ provider }) => provider === "slack")
          ).toMatchObject([
            {
              pick: "messages.message",
              ready: true,
              conditions: ["where"],
            },
            {
              pick: "messages.reply",
              ready: true,
              conditions: ["where"],
            },
          ]);
          expect(() => slackWhen("")).toThrow();
          expect(
            yield* store(
              (s) => s.create(draft({}, { when: slackWhen("CMESSAGES") })),
              org
            )
          ).toMatchObject({ enabled: true });

          const condition = "Only after the production swap completed.";
          const conditioned = draft({}, { condition });
          const refused = yield* Effect.flip(
            store((s) => s.create(conditioned), org)
          );
          expect(refused._tag).toBe("TriggerUnsupported");
          yield* arm(org, { note: { condition } });
          const mine = yield* store((s) => s.list, org);
          const existing = mine.find(
            (candidate) => candidate.condition === condition
          );
          if (existing === undefined) {
            return yield* Effect.dieMessage("Expected a saved condition");
          }
          const { id } = existing;
          const kept = yield* store(
            (s) =>
              s.update({ id, draft: { ...conditioned, name: "Updated name" } }),
            org
          );
          expect(kept.condition).toBe(condition);
          const changed = yield* Effect.flip(
            store(
              (s) =>
                s.update({
                  id,
                  draft: { ...conditioned, condition: "Only for a hotfix." },
                }),
              org
            )
          );
          expect(changed._tag).toBe("TriggerUnsupported");
          yield* store((s) => s.update({ id, enabled: false }), org);
          const rearmed = yield* Effect.flip(
            store((s) => s.update({ id, enabled: true }), org)
          );
          expect(rearmed._tag).toBe("TriggerUnsupported");
          const cleared = yield* Effect.flip(
            store((s) => s.update({ id, draft: draft(), enabled: true }), org)
          );
          expect(cleared._tag).toBe("TriggerUnsupported");
          expect(yield* store((s) => s.get(id), org)).toMatchObject({
            enabled: false,
            condition,
          });
        })
    );

    test.effect(
      "history and retry distinguish deliveries from private evaluation rows",
      () =>
        Effect.gen(function* () {
          const org = "org_store_event_runs";
          const workspace = yield* installWorkspace(org, {
            userId: OWNER_USER,
          });
          const channel = uniqueId("C");
          yield* chooseChannel(workspace, channel);
          const when = slackWhen(channel);
          const trigger = yield* store(
            (s) => s.create(draft({}, { when })),
            org
          );
          const now = yield* nowMillis;
          const timestamp = slackTs(now, 0);
          yield* deliver(
            workspace,
            message(channel, timestamp, "Ready to release"),
            { nowMillis: now }
          );
          yield* drain;
          const [source] = yield* rows<{ id: string }>(
            sql`select id from ledger.events where org_id = ${org} and type = 'slack.message.posted'`
          );
          if (source === undefined) {
            return yield* Effect.dieMessage(
              "Expected a recorded Slack message"
            );
          }

          const preview = yield* at(new Date(now).toISOString())(
            store((s) => s.preview(when), org)
          );
          expect(preview.items).toEqual([]);

          const evalId = FireId.make(hashedId("fir", org, "evaluate"));
          const sendId = FireId.make(hashedId("fir", org, "send"));
          const failed = (id: FireId, dest: string) =>
            execute(sql`
          insert into ledger.fires
            (org_id, id, trigger_id, work_id, event_id, cause, destination, per_event,
             revision, armed_at, state, outcome, created_at)
          select org_id, ${id}, id, ${source.id}, ${source.id}, 'messages.message', ${dest}, true,
            encode(sha256(spec), 'hex'), enabled_at, 'done', 'not_sent', now()
          from ledger.triggers where org_id = ${org} and id = ${trigger.id}`);
          yield* failed(evalId, EVALUATE_DESTINATION);
          expect(
            (yield* store((s) => s.get(trigger.id), org)).lastRunAt
          ).toBeNull();
          expect(yield* store((s) => s.runs({}), org)).toEqual([]);
          expect(
            (yield* Effect.flip(store((s) => s.retry(evalId), org)))._tag
          ).toBe("RunNotFound");

          yield* failed(sendId, "me");
          const [delivery] = yield* store(
            (s) => s.runs({ triggerId: trigger.id }),
            org
          );
          expect(delivery).toMatchObject({
            id: sendId,
            chain: null,
            eventLabel: "Slack message posted",
            sourceUrl: `https://slack.com/app_redirect?team=${workspace.teamId}&channel=${channel}&message_ts=${timestamp}`,
            status: "not_sent",
          });
          expect(
            (yield* store((s) => s.get(trigger.id), org)).lastRunAt
          ).not.toBeNull();

          yield* setSourceEnabled(org, workspace.sourceId, false);
          const [hidden] = yield* store((s) => s.runs({}), org);
          expect(hidden?.sourceUrl).toBeUndefined();
          expect(
            (yield* Effect.flip(store((s) => s.retry(sendId), org)))._tag
          ).toBe("RunNotRetryable");
          yield* setSourceEnabled(org, workspace.sourceId, true);
          expect(yield* store((s) => s.retry(sendId), org)).toMatchObject({
            id: sendId,
            status: "pending",
          });

          yield* execute(sql`
            update ledger.fires set state = 'done', outcome = 'not_sent'
            where org_id = ${org} and id = ${sendId}
          `);
          yield* store(
            (s) => s.update({ id: trigger.id, enabled: false }),
            org
          );
          yield* store((s) => s.update({ id: trigger.id, enabled: true }), org);
          expect(
            (yield* Effect.flip(store((s) => s.retry(sendId), org)))._tag
          ).toBe("RunNotRetryable");
        })
    );
  }
);

it.live(makeStoreLayer(true, configuredJudge))(
  "trigger store with a configured judge",
  (test) => {
    test.effect(
      "does not change a trigger's matcher lane in either direction",
      () =>
        Effect.gen(function* () {
          const org = "org_store_configured_judge";
          expect(
            yield* Effect.map(TriggerStore, (s) => s.semanticConditions)
          ).toBe(true);
          const condition = "Only after the production swap completed.";
          const withCondition = draft({}, { condition });
          const legacy = yield* store((s) => s.create(draft()), org);
          const event = yield* store((s) => s.create(withCondition), org);

          const legacyToEvent = yield* Effect.flip(
            store((s) => s.update({ id: legacy.id, draft: withCondition }), org)
          );
          expect(legacyToEvent._tag).toBe("TriggerUnsupported");
          const eventToLegacy = yield* Effect.flip(
            store((s) => s.update({ id: event.id, draft: draft() }), org)
          );
          expect(eventToLegacy._tag).toBe("TriggerUnsupported");

          const updated = yield* store(
            (s) =>
              s.update({
                id: event.id,
                draft: { ...withCondition, name: "Same matcher" },
              }),
            org
          );
          expect(updated.enabledAt).toEqual(event.enabledAt);
          expect(updated.condition).toBe(condition);
          const off = yield* store(
            (s) => s.update({ id: event.id, enabled: false }),
            org
          );
          expect(off.enabled).toBe(false);
          const bypass = yield* Effect.flip(
            store(
              (s) => s.update({ id: event.id, draft: draft(), enabled: true }),
              org
            )
          );
          expect(bypass._tag).toBe("TriggerUnsupported");
          expect(yield* store((s) => s.get(event.id), org)).toMatchObject({
            enabled: false,
            condition,
          });
        })
    );
  }
);

it.effect(
  "both matchers treat any Slack source as event-based, while the API allows one source",
  () =>
    Effect.sync(() => {
      const github = production().sources[0];
      const slack = slackWhen("CROLLBACK").sources[0];
      const mixed = { when: { sources: [github, slack] } };
      expect(usesEventMatcher({ when: production() })).toBe(false);
      expect(usesEventMatcher(mixed)).toBe(true);
      expect(usesEventMatcher({ when: { sources: [slack, github] } })).toBe(
        true
      );
      expect(() => draft({}, mixed)).toThrow();
    })
);
