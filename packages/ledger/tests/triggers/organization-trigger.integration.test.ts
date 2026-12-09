import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { OrganizationId, PersonId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import type { Role } from "../../src/schema/settings";
import { LedgerTriggerDraft } from "../../src/schema/trigger";
import { GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { messageSubject } from "../../src/sources/slack/mapping/message-mapping";
import { Viewer } from "../../src/store/viewer";
import { ME } from "../../src/triggers/destinations";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { TriggerStoreLive } from "../../src/triggers/store/trigger-store-live";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  installWorkspace,
  message,
  slackChannel,
  slackTs,
  uniqueId,
  type Workspace,
} from "../support/test-slack";
import { execute, rows } from "../support/test-store";
import {
  arm,
  makeTriggerLayer,
  match,
  mentioning,
  OWNER_USER,
  senderLayer,
  shipped,
  triggerEventConfig,
} from "./trigger-support";

const layer = TriggerStoreLive.pipe(
  Layer.provide(GmailFeedNone),
  Layer.provide(triggerEventConfig(true)),
  Layer.provide(Layer.merge(senderLayer, SemanticTriggerOff)),
  Layer.provideMerge(makeTriggerLayer(true))
);

const as =
  (org: string, role: Role, user = OWNER_USER) =>
  <A, E, R>(call: Effect.Effect<A, E, R>) =>
    Effect.provideService(call, Viewer, {
      orgId: OrganizationId.make(org),
      principal: user,
      person: PersonId.make(personOf(user)),
      role,
    });

const store = <A, E>(
  org: string,
  role: Role,
  use: (triggers: typeof TriggerStore.Service) => Effect.Effect<A, E, Viewer>
) => Effect.flatMap(TriggerStore, (triggers) => as(org, role)(use(triggers)));

const shareChannel = (org: string, sourceId: string, channel: string) =>
  execute(
    sql`update ledger.source_targets set via = 'organization'
      where org_id = ${org} and source_id = ${sourceId} and target = ${channel}`
  );

const workspaceOf = (org: string) =>
  Effect.gen(function* () {
    const teamId = uniqueId("T");
    const bot = uniqueId("UBOT");
    yield* installWorkspace(org, { teamId, bot });
    const workspace = yield* installWorkspace(org, {
      teamId,
      userId: OWNER_USER,
      slackUserId: uniqueId("U"),
    });
    const channel = (name: string, shared: boolean) =>
      Effect.gen(function* () {
        const id = uniqueId("C");
        slackChannel(id, { name, members: [bot] });
        yield* chooseChannel(workspace, id, { name });
        if (shared) {
          yield* shareChannel(org, workspace.sourceId, id);
        }
        return { id, name };
      });
    return { bot, channel, workspace };
  });

const slackWhen = (...channels: string[]) => ({
  sources: [
    {
      _tag: "Message",
      events: { _tag: "Only", values: ["message"] },
      conditions:
        channels.length === 0
          ? []
          : [{ fieldId: "where", op: { _tag: "Is", values: channels } }],
    },
  ],
});

const orgDraft = (
  when: object,
  channel: { id: string; name: string } | undefined,
  patch: object = {}
) =>
  Schema.decodeUnknownSync(LedgerTriggerDraft)({
    name: "Org trigger",
    scope: "organization",
    when,
    ...(channel === undefined
      ? { prompt: "Tell everyone." }
      : mentioning([channel])),
    routes: [{ _tag: "Me" }],
    ...patch,
  });

const fires = (org: string) =>
  rows<{ destination: string; state: string }>(
    sql`select destination, state from ledger.fires where org_id = ${org} order by created_at, id`
  );

const post = (
  workspace: Workspace,
  channel: string,
  index: number,
  now: number
) =>
  Effect.zipRight(
    deliver(workspace, message(channel, slackTs(now, index), "hello"), {
      nowMillis: now,
    }),
    drain
  );

const fireTrigger = (
  org: string,
  channel: { id: string; name: string },
  on: string,
  n = 1
) =>
  arm(org, {
    n,
    since: "2026-11-01T00:00:00Z",
    note: {
      scope: "organization",
      ...mentioning([channel]),
      when: slackWhen(on),
    },
  });

it.live(layer)("organization triggers", (test) => {
  test.effect("only organization admins can write them", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_trg_admin_");
      const { channel } = yield* workspaceOf(org);
      const shared = yield* channel("shipped", true);
      const draft = orgDraft(slackWhen(shared.id), shared);

      const member = yield* store(org, "member", (s) => s.create(draft)).pipe(
        Effect.flip
      );
      expect(member._tag).toBe("OrganizationAdminRequired");

      const created = yield* store(org, "admin", (s) => s.create(draft));
      expect(created.scope).toBe("organization");

      const seen = yield* store(org, "member", (s) => s.list);
      expect(seen.map(({ id }) => id)).toEqual([created.id]);
      const other = yield* Effect.flatMap(TriggerStore, (s) =>
        as(org, "member", "usr_other")(s.get(created.id))
      );
      expect(other.id).toBe(created.id);

      for (const attempt of [
        (s: typeof TriggerStore.Service) =>
          Effect.asVoid(s.update({ id: created.id, enabled: false })),
        (s: typeof TriggerStore.Service) =>
          Effect.asVoid(
            s.update({
              id: created.id,
              draft: orgDraft(slackWhen(shared.id), shared, {
                name: "Renamed",
              }),
            })
          ),
        (s: typeof TriggerStore.Service) => s.remove(created.id),
      ]) {
        const demoted = yield* store(org, "member", attempt).pipe(Effect.flip);
        expect(demoted._tag).toBe("OrganizationAdminRequired");
      }
      expect(
        (yield* store(org, "admin", (s) => s.get(created.id))).enabled
      ).toBe(true);

      const disabled = yield* store(org, "admin", (s) =>
        s.update({ id: created.id, enabled: false })
      );
      expect(disabled.enabled).toBe(false);
      yield* store(org, "owner", (s) => s.remove(created.id));
      expect(yield* store(org, "admin", (s) => s.list)).toEqual([]);
    })
  );

  test.effect(
    "personal triggers stay private and ownership cannot change",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_trg_personal_");
        const { channel } = yield* workspaceOf(org);
        const shared = yield* channel("shipped", true);
        const personal = orgDraft(slackWhen(shared.id), shared, {
          scope: "personal",
          name: "Mine",
        });
        const mine = yield* store(org, "member", (s) => s.create(personal));
        expect(mine.scope).toBe("personal");
        const theirs = yield* Effect.flatMap(TriggerStore, (s) =>
          as(org, "admin", "usr_other")(s.list)
        );
        expect(theirs).toEqual([]);
        const converted = yield* store(org, "admin", (s) =>
          s.update({
            id: mine.id,
            draft: orgDraft(slackWhen(shared.id), shared),
          })
        ).pipe(Effect.flip);
        expect(converted._tag).toBe("TriggerUnsupported");
      })
  );

  test.effect("they are refused on private or unshared sources", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_trg_refused_");
      const { channel } = yield* workspaceOf(org);
      const shared = yield* channel("shipped", true);
      const personal = yield* channel("mine", false);
      const refuse = (draft: LedgerTriggerDraft) =>
        store(org, "admin", (s) => s.create(draft)).pipe(
          Effect.flip,
          Effect.map((error) =>
            error._tag === "TriggerUnsupported" ? error.problems : []
          )
        );

      expect(yield* refuse(orgDraft(slackWhen(personal.id), personal))).toEqual(
        [
          "Organization triggers can only watch Slack channels the organization bot records. Add them under Sources, Organization.",
        ]
      );
      expect(yield* refuse(orgDraft(slackWhen(shared.id), undefined))).toEqual([
        "An organization trigger posts to a Slack channel. Mention one with #.",
      ]);
      const gmail = Schema.decodeUnknownSync(LedgerTriggerDraft)({
        name: "Mail",
        scope: "organization",
        when: { sources: [{ _tag: "GmailReceived", mailboxId: "mbx" }] },
        prompt: "New Gmail mail was received.",
        routes: [{ _tag: "InAvazal" }],
      });
      expect((yield* refuse(gmail))[0]).toContain("can't use Gmail");
      expect(
        yield* refuse(
          orgDraft(slackWhen(shared.id), shared, { condition: "Is it urgent?" })
        )
      ).toEqual(["Semantic trigger conditions are not configured."]);
      expect(
        (yield* store(org, "admin", (s) => s.organizationChannels)).map(
          ({ id }) => id
        )
      ).toEqual([shared.id]);
    })
  );

  test.effect(
    "an organization Slack trigger fires once on a shared channel",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_trg_slack_");
        const { channel, workspace } = yield* workspaceOf(org);
        const shared = yield* channel("shipped", true);
        const personal = yield* channel("mine", false);
        const target = yield* channel("announce", true);
        yield* fireTrigger(org, target, shared.id);
        yield* fireTrigger(org, target, personal.id, 2);
        const now = yield* nowMillis;

        yield* post(workspace, personal.id, 1, now);
        yield* post(workspace, shared.id, 2, now);
        yield* match(org);
        yield* match(org);

        expect(
          (yield* fires(org)).map(({ destination }) => destination)
        ).toEqual([ME]);
      })
  );

  test.effect(
    "a trigger without a channel listens only where its note names one",
    () =>
      Effect.gen(function* () {
        const org = uniqueId("org_trg_any_");
        const { bot, channel, workspace } = yield* workspaceOf(org);
        const mine = yield* channel("mine", false);
        const shared = yield* channel("shared", true);
        const second = yield* channel("second", false);
        const teamOnly = yield* channel("team-only", true);
        yield* execute(sql`update ledger.slack_memberships set slack_user_id = ${bot}
        where org_id = ${org} and channel_id = ${teamOnly.id}`);
        const anyPersonal = yield* store(org, "admin", (s) =>
          s.create(
            orgDraft(slackWhen(), undefined, {
              name: "Any personal",
              scope: "personal",
            })
          )
        );
        const multiPersonal = yield* store(org, "admin", (s) =>
          s.create(
            orgDraft(slackWhen(mine.id, second.id), undefined, {
              name: "Selected personal",
              scope: "personal",
            })
          )
        );
        const anyOrg = yield* store(org, "admin", (s) =>
          s.create(orgDraft(slackWhen(), shared, { name: "Any organization" }))
        );
        const now = yield* nowMillis;
        const channels = [mine, second, shared, teamOnly];
        const timestamp = (index: number) => slackTs(now + 601_000, index);
        yield* Effect.forEach(channels, ({ id }, index) =>
          deliver(
            index === 3 ? { ...workspace, slackUserId: bot } : workspace,
            message(id, timestamp(index), "hello"),
            { nowMillis: now }
          )
        );
        yield* drain;
        yield* match(org);
        const matched = yield* rows<{ trigger_id: string; subject: string }>(
          sql`select f.trigger_id, e.subject from ledger.fires f
          join ledger.events e on e.org_id = f.org_id and e.id = f.event_id
          where f.org_id = ${org}`
        );
        const subjects = channels.map(({ id }, index) =>
          messageSubject(id, timestamp(index))
        );
        const subjectsOf = (triggerId: string) =>
          matched
            .filter(({ trigger_id }) => trigger_id === triggerId)
            .map(({ subject }) => subject)
            .sort();

        expect(subjectsOf(anyPersonal.id)).toEqual([]);
        expect(subjectsOf(multiPersonal.id)).toEqual(
          subjects.slice(0, 2).sort()
        );
        expect(subjectsOf(anyOrg.id)).toEqual(subjects.slice(2, 3));
      })
  );

  test.effect("they fail closed when the channel stops being shared", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_trg_closed_");
      const { channel, workspace } = yield* workspaceOf(org);
      const shared = yield* channel("shipped", true);
      const target = yield* channel("announce", true);
      yield* fireTrigger(org, target, shared.id);
      const now = yield* nowMillis;

      yield* execute(
        sql`update ledger.source_targets set state = 'stopped'
          where org_id = ${org} and target = ${shared.id}`
      );
      yield* post(workspace, shared.id, 1, now);
      yield* match(org);
      expect(yield* fires(org)).toEqual([]);

      yield* execute(
        sql`update ledger.source_targets set state = 'recording', via = 'personal'
          where org_id = ${org} and target = ${shared.id}`
      );
      yield* post(workspace, shared.id, 2, now);
      yield* match(org);
      expect(yield* fires(org)).toEqual([]);

      yield* shareChannel(org, workspace.sourceId, shared.id);
      yield* execute(
        sql`update ledger.slack_connections set token = null
          where org_id = ${org} and bot`
      );
      yield* post(workspace, shared.id, 3, now);
      yield* match(org);
      expect(yield* fires(org)).toEqual([]);
    })
  );

  test.effect(
    "an organization GitHub trigger fires once and needs the install",
    () =>
      Effect.gen(function* () {
        const connected = uniqueId("org_trg_github_");
        const detached = uniqueId("org_trg_github_off_");
        const channels = new Map<string, { id: string; name: string }>();
        for (const org of [connected, detached]) {
          const { channel } = yield* workspaceOf(org);
          const target = yield* channel("announce", true);
          channels.set(org, target);
          yield* arm(org, {
            note: { scope: "organization", ...mentioning([target]) },
          });
          yield* shipped(org);
          yield* execute(
            sql`insert into ledger.github_installs (installation_id, org_id, source_id, account_id, account, account_type, state)
            select ${uniqueId("inst")}, ${org}, id, '1', 'acme', 'Organization',
              ${org === connected ? "active" : "revoked"}
            from ledger.sources where org_id = ${org} and kind = 'github'`
          );
        }
        yield* match(connected);
        yield* match(connected);
        yield* match(detached);
        expect(
          (yield* fires(connected)).map(({ destination }) => destination)
        ).toEqual([ME]);
        expect(yield* fires(detached)).toEqual([]);
      })
  );
});
