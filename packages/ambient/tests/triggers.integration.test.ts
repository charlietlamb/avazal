import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
  trigger,
} from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  conditionsOf,
  readsOf,
  type TriggerDraft,
  type TriggerScope,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { ConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { eq, sql } from "drizzle-orm";
import { Array as Arr, ConfigProvider, Effect, Layer } from "effect";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { Triggers, TriggersLive } from "../src/services/triggers";
import {
  DESCRIBED,
  describeCalls,
  RecordedDescribeLive,
} from "./support/recorded-describer";
import { StoredNoticesLive } from "./support/stored-notices";

const TriggersTestLive = TriggersLive.pipe(
  Layer.provide(StoredNoticesLive),
  Layer.provide(RecordedDescribeLive),
  Layer.provideMerge(TriggerStoreLive),
  Layer.provideMerge(RunStoreLive.pipe(Layer.provideMerge(RunWakeLive))),
  Layer.provideMerge(ConnectionsLive),
  Layer.provide(HarnessesLive),
  Layer.provide(FetchHttpClient.layer),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const tenancy = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(`${slug}-a`);
    const member = yield* seedMember(admin.organizationId, `${slug}-b`);
    const outsider = yield* seedOrganization(`${slug}-c`);
    return { admin, member, outsider };
  });

const connect = (member: Member, shared: boolean) =>
  Effect.flatMap(Connections, (keys) =>
    keys.connect(member, {
      _tag: "PasteKey",
      key: "fake_secret_value_123",
      shared,
    })
  );

const draftFor = (
  connectionId: AgentConnectionId,
  scope: TriggerScope
): TriggerDraft => ({
  name: "Support bugs",
  scope,
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [
      { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
      { fieldId: "where", op: { _tag: "Is", values: ["C_support"] } },
    ],
  }),
  agent: { _tag: "Connected", connectionId, targetId: "demo" },
  prompt: "Find the cause and open a draft PR.",
});

const LIST = toExternalId("F_lr09_list");

const seedConversation = (
  owner: Member,
  name: string,
  shared: SharedState,
  seated = true,
  kind: ConversationKind = "channel"
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const at = new Date();
      const { organizationId, userId } = owner;
      const workspaceId = `cws_${organizationId}`;
      const memberExternalId = `U${organizationId}`;
      const id = ConversationId.make(`chcv_${organizationId}_${name}`);
      await db
        .insert(chatWorkspace)
        .values({
          id: workspaceId,
          organizationId,
          provider: "slack",
          externalId: `T${organizationId}`,
          name: Buffer.from("Acme"),
          status: "live",
          createdAt: at,
          updatedAt: at,
        })
        .onConflictDoNothing();
      await db
        .insert(chatAccount)
        .values({
          id: `cacc_${organizationId}`,
          organizationId,
          workspaceId,
          userId,
          memberExternalId,
          status: "active",
          createdAt: at,
          updatedAt: at,
        })
        .onConflictDoNothing();
      await db.insert(chatConversation).values({
        id,
        organizationId,
        workspaceId,
        externalId: `C_${name}`,
        kind,
        shared,
        properties: Buffer.from("{}"),
        syncedAt: at,
      });
      if (seated) {
        await db.insert(chatMembership).values({
          accountId: `cacc_${organizationId}`,
          conversationId: id,
          organizationId,
        });
      }
      return id;
    })
  );

const tagOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

it.live(TriggersTestLive)("triggers", (it) => {
  it.effect("round-trips a trigger through sealed storage", () =>
    Effect.gen(function* () {
      const { admin } = yield* tenancy("trg-roundtrip");
      const triggers = yield* Triggers;
      const key = yield* connect(admin, true);
      const draft = draftFor(key.id, "team");
      const created = yield* triggers.create(admin, draft);
      expect(created).toMatchObject({
        ...draft,
        ownerId: admin.userId,
        enabled: true,
        paused: null,
        lastRunAt: null,
        suggested: false,
      });
      expect(yield* triggers.list(admin)).toEqual([created]);

      const [raw] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() => db.select().from(trigger))
      );
      const sealedName = Buffer.from(raw?.name as Uint8Array).toString(
        "latin1"
      );
      expect(sealedName).not.toContain("Support bugs");

      const edited = yield* triggers.update(admin, created.id, {
        ...draft,
        name: "Billing bugs",
        when: whenOf({
          _tag: "Message",
          events: ANY,
          conditions: [
            { fieldId: "about", op: { _tag: "Contains", text: "billing" } },
          ],
        }),
      });
      expect(edited.name).toBe("Billing bugs");
      expect(conditionsOf(edited.when)).toEqual([
        { fieldId: "about", op: { _tag: "Contains", text: "billing" } },
      ]);

      expect((yield* triggers.toggle(admin, created.id, false)).enabled).toBe(
        false
      );
      expect((yield* triggers.toggle(admin, created.id, true)).enabled).toBe(
        true
      );
      yield* triggers.remove(admin, created.id);
      expect(yield* triggers.list(admin)).toEqual([]);
    })
  );

  it.effect("reads suggested only for a rule that was never turned on", () =>
    Effect.gen(function* () {
      const { admin } = yield* tenancy("trg-suggested");
      const triggers = yield* Triggers;
      const key = yield* connect(admin, true);
      const draft = draftFor(key.id, "personal");
      const suggestedOf = (id: string) =>
        Effect.map(
          triggers.list(admin),
          (rows) => rows.find((row) => row.id === id)?.suggested
        );

      const own = yield* triggers.create(admin, draft);
      expect(own.suggested).toBe(false);
      yield* triggers.toggle(admin, own.id, false);
      expect(yield* suggestedOf(own.id)).toBe(false);

      const agent = yield* triggers.create(admin, draft);
      yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .update(trigger)
            .set({ enabled: false, enabledAt: null })
            .where(eq(trigger.id, agent.id))
        )
      );
      expect(yield* suggestedOf(agent.id)).toBe(true);
      yield* triggers.toggle(admin, agent.id, true);
      yield* triggers.toggle(admin, agent.id, false);
      expect(yield* suggestedOf(agent.id)).toBe(false);
    })
  );

  it.effect("only admins create and edit team triggers", () =>
    Effect.gen(function* () {
      const { admin, member } = yield* tenancy("trg-admin");
      const triggers = yield* Triggers;
      const shared = yield* connect(admin, true);
      expect(
        yield* tagOf(triggers.create(member, draftFor(shared.id, "team")))
      ).toBe("Forbidden");

      const team = yield* triggers.create(admin, draftFor(shared.id, "team"));
      expect((yield* triggers.list(member)).map(({ id }) => id)).toEqual([
        team.id,
      ]);
      const teamDraft = draftFor(shared.id, "team");
      expect(yield* tagOf(triggers.update(member, team.id, teamDraft))).toBe(
        "Forbidden"
      );
      expect(yield* tagOf(triggers.toggle(member, team.id, false))).toBe(
        "Forbidden"
      );
      expect(yield* tagOf(triggers.remove(member, team.id))).toBe("Forbidden");
    })
  );

  it.effect("team triggers need a shared workspace key", () =>
    Effect.gen(function* () {
      const { admin } = yield* tenancy("trg-shared");
      const triggers = yield* Triggers;
      const personal = yield* connect(admin, false);
      expect(
        yield* tagOf(triggers.create(admin, draftFor(personal.id, "team")))
      ).toBe("SharedKeyRequired");
      const mine = yield* triggers.create(
        admin,
        draftFor(personal.id, "personal")
      );
      expect(
        yield* tagOf(
          triggers.update(admin, mine.id, draftFor(personal.id, "team"))
        )
      ).toBe("SharedKeyRequired");
    })
  );

  it.effect("keeps personal triggers to their owner and org", () =>
    Effect.gen(function* () {
      const { admin, member, outsider } = yield* tenancy("trg-personal");
      const triggers = yield* Triggers;
      const key = yield* connect(member, false);
      const mine = yield* triggers.create(member, draftFor(key.id, "personal"));
      expect(yield* triggers.list(admin)).toEqual([]);
      expect(yield* triggers.list(outsider)).toEqual([]);
      expect(yield* tagOf(triggers.remove(admin, mine.id))).toBe(
        "TriggerNotFound"
      );
      expect(yield* tagOf(triggers.toggle(outsider, mine.id, false))).toBe(
        "TriggerNotFound"
      );
      expect(
        yield* tagOf(triggers.update(admin, mine.id, draftFor(key.id, "team")))
      ).toBe("TriggerNotFound");
    })
  );

  it.effect("reads a row written before 0107 as a message trigger", () =>
    Effect.gen(function* () {
      const { admin } = yield* tenancy("trg-legacy");
      const triggers = yield* Triggers;
      const key = yield* connect(admin, true);
      const created = yield* triggers.create(admin, draftFor(key.id, "team"));
      yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .update(trigger)
            .set({
              sources: sql`default`,
              routes: sql`default`,
              agentKind: null,
              schedule: null,
            })
            .where(eq(trigger.id, created.id))
        )
      );
      expect(yield* triggers.list(admin)).toEqual([
        { ...created, routes: [{ _tag: "Thread", mode: "draft" }] },
      ]);
    })
  );

  it.effect(
    "SC-26: stores a schedule with no routes as [] and an Avazal agent by kind",
    () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-union");
        const store = yield* TriggerStore;
        const saved = yield* store.insert(admin, {
          name: "Monday digest",
          scope: "team",
          when: whenOf({
            _tag: "Schedule",
            days: ["monday"],
            at: "08:00",
            reads: [],
          }),
          agent: { _tag: "Avazal" },
          prompt: "Summarise last week.",
        });
        expect(saved).toMatchObject({
          when: whenOf({
            _tag: "Schedule",
            days: ["monday"],
            at: "08:00",
            reads: [],
          }),
          routes: [],
          agent: { _tag: "Avazal" },
        });
        const [raw] = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db.select().from(trigger).where(eq(trigger.id, saved.id))
          )
        );
        expect(raw).toMatchObject({
          sources: ["schedule"],
          when: null,
          routes: [],
          agentKind: "avazal",
          connectionId: null,
        });
        const ids = (kind: "message" | "schedule") =>
          Effect.map(store.enabledFor(admin.organizationId, kind), (found) =>
            found.map(({ id }) => id)
          );
        expect(yield* ids("schedule")).toEqual([saved.id]);
        expect(yield* ids("message")).toEqual([]);
      })
  );

  it.effect(
    "saves a schedule on a connected key with its next slot; the Avazal agent stays refused",
    () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-schedule");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const reads = yield* Effect.forEach(Arr.range(1, 50), (index) =>
          seedConversation(admin, `read_${index}`, "none", false)
        );
        const schedule: TriggerDraft = {
          ...draftFor(key.id, "team"),
          when: whenOf({
            _tag: "Schedule",
            days: ["monday"],
            at: "08:00",
            reads,
          }),
          routes: [],
        };
        const saved = yield* triggers.create(admin, schedule);
        const [raw] = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db.select().from(trigger).where(eq(trigger.id, saved.id))
          )
        );
        expect(saved.when).toEqual(schedule.when);
        expect(raw?.sources).toEqual(["schedule"]);
        expect(raw?.nextRunAt?.getUTCDay()).toBe(1);
        expect(raw?.nextRunAt?.getTime()).toBeGreaterThan(Date.now());
        expect(
          yield* tagOf(
            triggers.create(admin, { ...schedule, agent: { _tag: "Avazal" } })
          )
        ).toBe("AgentUnavailable");
      })
  );

  it.effect(
    "LR-09: a List route in a shared conversation is refused with a message",
    () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-lr09");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const internal = yield* seedConversation(admin, "internal", "none");
        const external = yield* seedConversation(admin, "external", "external");
        const pending = yield* seedConversation(admin, "pending", "pending");
        const listRoutes = (conversationId: ConversationId) =>
          [{ _tag: "List", conversationId, listId: LIST }] as const;
        const listIn = (conversationId: ConversationId): TriggerDraft => ({
          ...draftFor(key.id, "team"),
          routes: listRoutes(conversationId),
        });

        const saved = yield* triggers.create(admin, listIn(internal));
        expect(saved.routes).toEqual(listRoutes(internal));
        const refused = {
          _tag: "SharedListRoute",
          message: "A list route can't point at a shared channel.",
        };
        expect(
          yield* Effect.flip(triggers.create(admin, listIn(external)))
        ).toMatchObject(refused);
        expect(
          yield* Effect.flip(triggers.create(admin, listIn(pending)))
        ).toMatchObject(refused);
        expect(
          yield* Effect.flip(triggers.update(admin, saved.id, listIn(external)))
        ).toMatchObject(refused);
        expect((yield* triggers.get(admin, saved.id)).routes).toEqual(
          listRoutes(internal)
        );
      })
  );

  it.effect(
    "LR-10: a Channel{post} or List route in a conversation the owner isn't in is Forbidden",
    () =>
      Effect.gen(function* () {
        const { admin, outsider } = yield* tenancy("trg-lr10");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const joined = yield* seedConversation(admin, "joined", "none");
        const away = yield* seedConversation(admin, "away", "none", false);
        const routed = (
          ...routes: NonNullable<TriggerDraft["routes"]>
        ): TriggerDraft => ({ ...draftFor(key.id, "team"), routes });
        const post = (conversationId: ConversationId) =>
          ({ _tag: "Channel", conversationId, mode: "post" }) as const;
        const list = (conversationId: ConversationId) =>
          ({ _tag: "List", conversationId, listId: LIST }) as const;

        const saved = yield* triggers.create(
          admin,
          routed(post(joined), list(joined))
        );
        expect(yield* tagOf(triggers.create(admin, routed(post(away))))).toBe(
          "Forbidden"
        );
        expect(yield* tagOf(triggers.create(admin, routed(list(away))))).toBe(
          "Forbidden"
        );
        expect(
          yield* tagOf(triggers.update(admin, saved.id, routed(post(away))))
        ).toBe("Forbidden");
        expect((yield* triggers.get(admin, saved.id)).routes).toEqual([
          post(joined),
          list(joined),
        ]);
        yield* triggers.create(
          admin,
          routed({ _tag: "Channel", conversationId: away, mode: "draft" })
        );

        const left = yield* seedConversation(admin, "left", "none");
        yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .update(chatMembership)
              .set({ leftAt: new Date() })
              .where(eq(chatMembership.conversationId, left))
          )
        );
        expect(yield* tagOf(triggers.create(admin, routed(post(left))))).toBe(
          "Forbidden"
        );

        const foreign = yield* seedConversation(outsider, "foreign", "none");
        const foreignDraft = routed({
          _tag: "Channel",
          conversationId: foreign,
          mode: "draft",
        });
        expect(yield* tagOf(triggers.create(admin, foreignDraft))).toBe(
          "Forbidden"
        );
        expect(
          yield* tagOf(triggers.create(admin, routed(list(foreign))))
        ).toBe("Forbidden");

        yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .update(chatAccount)
              .set({ status: "revoked" })
              .where(eq(chatAccount.userId, admin.userId))
          )
        );
        expect(yield* tagOf(triggers.create(admin, routed(post(joined))))).toBe(
          "Forbidden"
        );
      })
  );

  it.effect(
    "BD-060: a schedule reading a private or shared conversation its owner isn't in is Forbidden on create and update",
    () =>
      Effect.gen(function* () {
        const { admin, outsider } = yield* tenancy("trg-bd060");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const seated = yield* seedConversation(
          admin,
          "tasks",
          "none",
          true,
          "private"
        );
        const hidden = yield* seedConversation(
          admin,
          "triage",
          "none",
          false,
          "private"
        );
        const open = yield* seedConversation(admin, "general", "none", false);
        const external = yield* seedConversation(
          admin,
          "partners",
          "external",
          false
        );
        const foreign = yield* seedConversation(outsider, "foreign", "none");
        const reading = (...reads: ConversationId[]): TriggerDraft => ({
          name: "Morning digest",
          scope: "team",
          when: whenOf({
            _tag: "Schedule",
            days: ["monday"],
            at: "09:00",
            reads,
          }),
          agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
          prompt: "Summarise the day.",
        });

        const saved = yield* triggers.create(admin, reading(seated, open));
        expect(yield* tagOf(triggers.create(admin, reading(hidden)))).toBe(
          "Forbidden"
        );
        expect(yield* tagOf(triggers.create(admin, reading(foreign)))).toBe(
          "Forbidden"
        );
        expect(yield* tagOf(triggers.create(admin, reading(external)))).toBe(
          "Forbidden"
        );
        expect(
          yield* tagOf(triggers.update(admin, saved.id, reading(hidden)))
        ).toBe("Forbidden");
        expect(readsOf((yield* triggers.get(admin, saved.id)).when)).toEqual([
          seated,
          open,
        ]);
        expect(yield* triggers.list(admin)).toHaveLength(1);
      })
  );

  it.effect("refuses an agent that isn't connected or is broken", () =>
    Effect.gen(function* () {
      const { admin, member } = yield* tenancy("trg-agent");
      const triggers = yield* Triggers;
      const someoneElses = yield* connect(admin, false);
      expect(
        yield* tagOf(
          triggers.create(member, draftFor(someoneElses.id, "personal"))
        )
      ).toBe("AgentUnavailable");

      const key = yield* connect(admin, true);
      const team = yield* triggers.create(admin, draftFor(key.id, "team"));
      yield* triggers.toggle(admin, team.id, false);
      yield* Effect.flatMap(Connections, (keys) => keys.mark(key.id, "broken"));
      expect(yield* tagOf(triggers.toggle(admin, team.id, true))).toBe(
        "AgentUnavailable"
      );
    })
  );

  it.effect(
    "describe hands the words and the draft being edited to the describer and returns its reply",
    () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-describe");
        const triggers = yield* Triggers;
        const current = draftFor((yield* connect(admin, false)).id, "personal");
        describeCalls.length = 0;
        expect(yield* triggers.describe(admin, { text: "new rule" })).toEqual(
          DESCRIBED
        );
        expect(
          yield* triggers.describe(admin, { text: "make it urgent", current })
        ).toEqual(DESCRIBED);
        expect(describeCalls).toEqual([
          { member: admin, input: { text: "new rule" } },
          { member: admin, input: { text: "make it urgent", current } },
        ]);
      })
  );

  it.effect(
    "keeps the owner's words and references exactly, and reads rows without references as before",
    () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-refs");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const seated = yield* seedConversation(admin, "tasks", "none");
        const prompt = "#tasks anything about billing, ping @Ada";
        const refs = [
          { kind: "channel", id: seated, label: "tasks", start: 0, end: 6 },
          { kind: "person", id: "member:U1", label: "Ada", start: 36, end: 40 },
        ] as const;
        const draft: TriggerDraft = {
          ...draftFor(key.id, "personal"),
          when: whenOf({ _tag: "Message", events: ANY, conditions: [] }, true),
          prompt,
          refs,
        };

        const created = yield* triggers.create(admin, draft);
        expect(created).toMatchObject({ prompt, refs });
        expect(created.when.fitsPrompt).toBe(true);
        expect(conditionsOf(created.when)).toEqual([]);
        expect(yield* triggers.get(admin, created.id)).toEqual(created);
        expect(yield* triggers.list(admin)).toEqual([created]);

        const rowOf = (id: string) =>
          Effect.flatMap(Database, (db) =>
            Effect.promise(() =>
              db.select().from(trigger).where(eq(trigger.id, id))
            )
          ).pipe(Effect.map(([row]) => row));
        expect(
          Buffer.from((yield* rowOf(created.id))?.refs as Uint8Array).toString(
            "latin1"
          )
        ).not.toContain("Ada");

        const reworded = "#tasks anything about invoices";
        const edited = yield* triggers.update(admin, created.id, {
          ...draft,
          prompt: reworded,
          refs: [refs[0]],
        });
        expect(edited).toMatchObject({ prompt: reworded, refs: [refs[0]] });

        const cleared = yield* triggers.update(admin, created.id, {
          ...draft,
          prompt: reworded,
          refs: [],
        });
        expect(cleared.prompt).toBe(reworded);
        expect("refs" in cleared).toBe(false);

        const plain = yield* triggers.create(
          admin,
          draftFor(key.id, "personal")
        );
        expect("refs" in plain).toBe(false);
        expect((yield* rowOf(plain.id))?.refs).toBeNull();
        expect((yield* rowOf(cleared.id))?.refs).toBeNull();
      })
  );

  it.effect(
    "refuses a reference to a conversation the member can't see, and a team trigger that mentions DMs or email",
    () =>
      Effect.gen(function* () {
        const { admin, outsider } = yield* tenancy("trg-ref-access");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const hidden = yield* seedConversation(
          admin,
          "triage",
          "none",
          false,
          "private"
        );
        const foreign = yield* seedConversation(outsider, "foreign", "none");
        const open = yield* seedConversation(admin, "general", "none", false);
        const mentioning = (
          scope: TriggerScope,
          id: string,
          label: string,
          text = `#${label}`
        ): TriggerDraft => ({
          ...draftFor(key.id, scope),
          prompt: `Watch ${text}`,
          refs: [
            { kind: "channel", id, label, start: 6, end: 6 + text.length },
          ],
        });

        expect(
          yield* tagOf(
            triggers.create(admin, mentioning("team", hidden, "triage"))
          )
        ).toBe("Forbidden");
        expect(
          yield* tagOf(
            triggers.create(admin, mentioning("team", foreign, "foreign"))
          )
        ).toBe("Forbidden");
        const saved = yield* triggers.create(
          admin,
          mentioning("team", open, "general")
        );
        expect(
          yield* tagOf(
            triggers.update(
              admin,
              saved.id,
              mentioning("team", hidden, "triage")
            )
          )
        ).toBe("Forbidden");

        const dms = (scope: TriggerScope) =>
          mentioning(scope, "@dms", "DMs", "DMs");
        expect(yield* tagOf(triggers.create(admin, dms("team")))).toBe(
          "Forbidden"
        );
        expect(
          yield* tagOf(triggers.update(admin, saved.id, dms("team")))
        ).toBe("Forbidden");
        const own = yield* triggers.create(admin, dms("personal"));
        expect(own.refs).toEqual(dms("personal").refs);
      })
  );

  it.effect(
    "DS-07: a member's 31st describe in a minute is RateLimited before the describer runs, and others are unaffected",
    () =>
      Effect.gen(function* () {
        const { admin, member } = yield* tenancy("trg-describe-limit");
        const triggers = yield* Triggers;
        yield* Effect.forEach(Arr.range(1, 30), () =>
          triggers.describe(admin, { text: "a rule" })
        );
        describeCalls.length = 0;
        const refused = yield* Effect.flip(
          triggers.describe(admin, { text: "a rule" })
        );
        expect(refused._tag).toBe("RateLimited");
        expect(refused.retryAfterSeconds).toBeGreaterThan(0);
        expect(describeCalls).toEqual([]);
        expect(yield* triggers.describe(member, { text: "a rule" })).toEqual(
          DESCRIBED
        );
      })
  );
});
