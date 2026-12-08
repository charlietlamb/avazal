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
import { Viewer } from "../../src/store/viewer";
import { requeueDead } from "../../src/sweeper/sweep-repository";
import { INTERRUPTED } from "../../src/triggers/store/fires-repository";
import { TriggerStoreLive } from "../../src/triggers/store/trigger-store-live";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { execute } from "../support/test-store";
import {
  arm,
  botIn,
  botLeaves,
  fired,
  match,
  mentioning,
  OWNER_USER,
  senderLayer,
  shipped,
  triggerLayer,
} from "./trigger-support";

const WORK_ID = /^wrk_/;

const storeLayer = TriggerStoreLive.pipe(
  Layer.provide(senderLayer),
  Layer.provideMerge(triggerLayer)
);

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
    "a note mentions only channels the bot can post to, checked on every save",
    () =>
      Effect.gen(function* () {
        const org = "org_store_channels";
        const [team, eng] = yield* botIn(org, "team", "eng");
        const teamId = team?.id ?? "";
        const engId = eng?.id ?? "";
        expect(yield* store((s) => s.channels, org)).toEqual([
          { id: engId, name: "eng" },
          { id: teamId, name: "team" },
        ]);

        const posting = mentioning([{ id: teamId, name: "team" }]);
        const created = yield* store((s) => s.create(draft({}, posting)), org);
        expect(created.refs).toEqual([
          expect.objectContaining({ kind: "channel", id: teamId }),
        ]);

        const unknown = yield* Effect.flip(
          store(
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
          )
        );
        expect(unknown).toMatchObject({
          _tag: "TriggerUnsupported",
          problems: ["#nowhere"],
          hint: "The Avazal bot isn't in #nowhere, so it can't post there.",
        });

        yield* botLeaves({ id: teamId, name: "team" });
        expect(yield* store((s) => s.channels, org)).toEqual([
          { id: engId, name: "eng" },
        ]);
        const left = yield* Effect.flip(
          store(
            (s) => s.update({ id: created.id, draft: draft({}, posting) }),
            org
          )
        );
        expect(left).toMatchObject({
          _tag: "TriggerUnsupported",
          hint: "The Avazal bot isn't in #team, so it can't post there.",
        });
        expect(
          yield* store((s) => s.update({ id: created.id, enabled: false }), org)
        ).toMatchObject({ enabled: false });
        expect(yield* store((s) => s.list, org)).toHaveLength(1);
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
          sql`update ledger.fires set state = 'done', outcome = 'unknown', reason = 'slack_unreachable', settled_at = now() where org_id = ${org}`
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
