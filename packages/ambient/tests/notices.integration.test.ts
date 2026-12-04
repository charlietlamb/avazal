import { expect } from "bun:test";
import { Connections } from "@avazal/agents/repositories/connections";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Rejected } from "@avazal/chat/domain/errors";
import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { Database } from "@avazal/db/client";
import { agentRunEvent, ambientReceipt } from "@avazal/db/schema";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  isBudgeted,
  NoticeTemplate,
  type ReceiptId,
} from "@avazal/schema/ambient/effects";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { whenOf } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member, MemberId } from "@avazal/schema/principal";
import { RateLimited } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import {
  assertAsyncProperty,
  propertyTimeout,
} from "@avazal/testing/property/runs";
import { and, eq, sql } from "drizzle-orm";
import {
  Cause,
  Duration,
  Effect,
  Exit,
  FastCheck as fc,
  Option,
  Runtime,
} from "effect";
import { messageObject } from "../src/domain/links/message-object";
import {
  ReceiptStore,
  type StoredReceipt,
} from "../src/repositories/receipt-store";
import { TriggerStore } from "../src/repositories/trigger-store";
import { AmbientEffects } from "../src/services/ambient-effects";
import { NoticeDelivery } from "../src/services/notices/deliver-notice";
import { AmbientNotices } from "../src/services/notices/notices";
import { TriggerNotices } from "../src/services/trigger-notices";
import {
  EffectsTestLive,
  type Enqueued,
  queue,
  resetFakes,
  slack,
  step,
  team,
  templateBlocks,
  x,
} from "./support/effects-harness";

const BUDGET_RUNS = 30;

const sessionOf = (member: Member) => ({
  organizationId: member.organizationId,
  userId: member.userId,
});

const inbox = (member: Member) =>
  Effect.flatMap(SentNotices, (sent) =>
    sent.between(sessionOf(member), new Date(0), new Date(Date.now() + 60_000))
  );

const deliverQueued = Effect.gen(function* () {
  const delivery = yield* NoticeDelivery;
  const jobs = queue.enqueued.splice(0);
  return yield* Effect.forEach(jobs, ({ job }) =>
    job._tag === "DeliverNotice"
      ? Effect.exit(delivery.deliver(job))
      : Effect.succeed(Exit.void)
  );
});

const receiptOf = (id: ReceiptId) =>
  Effect.flatMap(ReceiptStore, (receipts) =>
    Effect.map(receipts.byId(id), Option.getOrThrow)
  );

const dmTsOf = (receipt: StoredReceipt) =>
  receipt.effect._tag === "Notify" ? receipt.effect.dmTs : undefined;

const pausedNotice = (owner: Member, triggerId: TriggerId, n: number) =>
  Effect.flatMap(AmbientNotices, (notices) =>
    notices.send(
      owner,
      step(`trigger:${triggerId}:paused:${n}`),
      Effect.succeed({
        effect: {
          _tag: "Notify" as const,
          subject: { _tag: "ChatMember" as const, member: "U0OWNER" },
          who: owner.memberId,
          template: "trigger_paused" as const,
          triggerId,
          pauseReason: "key_broken" as const,
        },
        recipientId: owner.userId,
        target: { _tag: "ChatMember" as const, member: "U0OWNER" },
      })
    )
  );

const stuckUrgent = (member: Member, message: MessageRef) => {
  const subject = messageObject(message);
  const stepKey = stepKeys.urgent(
    message.conversationId,
    message.id,
    member.userId
  );
  const send = Effect.flatMap(AmbientNotices, (notices) =>
    notices.send(
      member,
      step(stepKey),
      Effect.succeed({
        effect: {
          _tag: "Notify" as const,
          subject,
          who: member.memberId,
          template: "urgent" as const,
        },
        recipientId: member.userId,
        target: subject,
      })
    )
  );
  return stuck(member, stepKey, send);
};

const stuck = <E, R>(
  owner: Member,
  stepKey: string,
  send: Effect.Effect<unknown, E, R>
) =>
  Effect.gen(function* () {
    queue.crashNext = true;
    yield* Effect.flip(send);
    const receipts = yield* ReceiptStore;
    return Option.getOrThrow(
      yield* receipts.atStep(owner.organizationId, stepKey)
    );
  });

const stuckNotice = (owner: Member, triggerId: TriggerId, n: number) =>
  stuck(
    owner,
    `trigger:${triggerId}:paused:${n}`,
    pausedNotice(owner, triggerId, n)
  );

const aged = (id: ReceiptId, minutes: number) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(ambientReceipt)
        .set({ createdAt: new Date(Date.now() - minutes * 60_000) })
        .where(eq(ambientReceipt.id, id))
    )
  );

const unmarked = (id: ReceiptId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(ambientReceipt)
        .set({ effect: sql`${ambientReceipt.effect} - 'queuedAt'` })
        .where(eq(ambientReceipt.id, id))
    )
  );

const sweep = (id: ReceiptId) =>
  Effect.gen(function* () {
    queue.enqueued.length = 0;
    yield* Effect.flatMap(AmbientNotices, (notices) => notices.resend);
    return queue.enqueued.filter(
      ({ job }) => job._tag === "DeliverNotice" && job.receiptId === id
    );
  });

const deliverAll = (jobs: readonly Enqueued[]) =>
  Effect.flatMap(NoticeDelivery, (delivery) =>
    Effect.forEach(
      jobs,
      ({ job }) =>
        job._tag === "DeliverNotice" ? delivery.deliver(job) : Effect.void,
      { discard: true }
    )
  );

const slackTeam = (slug: string) =>
  Effect.zipLeft(team(slug, "slack"), resetFakes);

const needsYou = (slug: string) =>
  Effect.gen(function* () {
    const crew = yield* slackTeam(slug);
    const notice = {
      ...crew.message,
      who: crew.maya.memberId,
      template: "needs_you" as const,
    };
    const send = Effect.flatMap(AmbientEffects, (effects) =>
      effects.notify(crew.owner, notice, step(`${slug}:n1`))
    );
    return { ...crew, send };
  });

const state = (next: RunState): RunEvent => ({
  _tag: "StateChanged",
  state: next,
});

const reported = (summary: string): RunEvent => ({
  _tag: "Reported",
  summary,
  status: "done",
  outcomes: [],
  source: "agent",
});

const triggerOf = (owner: Member) =>
  Effect.gen(function* () {
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(owner, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    return yield* Effect.flatMap(TriggerStore, (triggers) =>
      triggers.insert(owner, {
        name: "Support bugs",
        scope: "team",
        when: whenOf({
          _tag: "Message",
          events: ANY,
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        }),
        agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
        prompt: "Find the cause",
        routes: [],
      })
    );
  });

const runFor = (member: Member, triggerId?: TriggerId) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const run = {
      id: yield* makeBrandedId(AgentRunId, "arun"),
      organizationId: member.organizationId,
      requesterUserId: member.userId,
      connectionId: null,
      access: "key" as const,
      harness: "fake" as const,
      title: "Fix invite links",
      target: null,
      state: "working" as const,
      externalId: null,
      externalUrl: null,
      source: { _tag: "Direct" as const },
      bound: false,
      cursor: null,
    };
    const created = yield* triggerId === undefined
      ? store.create(run)
      : store.createWithin(run, {
          cause: "message",
          limit: 100,
          since: new Date(0),
          triggerId,
        });
    const row = Option.getOrThrow(created);
    const append = (...events: readonly RunEvent[]) =>
      store.append(
        row,
        events.map((event) => ({ event, key: null }))
      );
    return { row, append };
  });

const runReceipts = (runId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ stepKey: ambientReceipt.stepKey })
        .from(ambientReceipt)
        .where(eq(ambientReceipt.runId, runId))
        .orderBy(ambientReceipt.createdAt)
    )
  );

const stepKinds = (runId: string) =>
  Effect.map(runReceipts(runId), (rows) =>
    rows.map(({ stepKey }) => stepKey.split(":")[2])
  );

it.live(EffectsTestLive, Math.max(60_000, propertyTimeout(400, BUDGET_RUNS)))(
  "one delivery path",
  (it) => {
    it.effect(
      "NT-01, NT-03: the same step key stores one receipt, enqueues one dedup id in its own group, and the job sends one DM",
      () =>
        Effect.gen(function* () {
          const { send } = yield* needsYou("nt-once");
          const first = yield* send;
          const again = yield* send;
          expect(again.id).toBe(first.id);
          expect(queue.enqueued.map(({ id, group }) => [id, group])).toEqual([
            [first.id, `notice:${first.id}`],
            [first.id, `notice:${first.id}`],
          ]);
          yield* deliverQueued;
          expect(slack.posted).toHaveLength(1);
          expect(slack.posted[0]?.to.userExternalId).toBe(x("U0MAYA"));
          expect(slack.posted[0]?.message.text).toBe("Needs you");
        })
    );

    it.effect(
      "NT-02: a crash between the insert and the enqueue is healed by the next Notify with the same key",
      () =>
        Effect.gen(function* () {
          const { send } = yield* needsYou("nt-crash-enqueue");
          queue.crashNext = true;
          const crashed = yield* Effect.exit(send);
          expect(Exit.isFailure(crashed) && Cause.isDie(crashed.cause)).toBe(
            true
          );
          expect(queue.enqueued).toEqual([]);
          const healed = yield* send;
          expect(queue.enqueued.map(({ id }) => id)).toEqual([healed.id]);
          yield* deliverQueued;
          expect(slack.posted).toHaveLength(1);
        })
    );

    it.effect(
      "NT-04: a crash after the post and before the fill repeats at most one DM",
      () =>
        Effect.gen(function* () {
          const { send } = yield* needsYou("nt-crash-post");
          const receipt = yield* send;
          const job = { _tag: "DeliverNotice" as const, receiptId: receipt.id };
          const delivery = yield* NoticeDelivery;
          slack.crashAfterPost = true;
          yield* Effect.exit(delivery.deliver(job));
          expect(dmTsOf(yield* receiptOf(receipt.id))).toBeUndefined();
          yield* delivery.deliver(job);
          yield* delivery.deliver(job);
          expect(slack.posted).toHaveLength(2);
        })
    );

    it.effect(
      "NT-05, NT-06, NT-07: a retried or repeated job posts nothing once the DM is recorded",
      () =>
        Effect.gen(function* () {
          const { send } = yield* needsYou("nt-retry");
          const receipt = yield* send;
          yield* deliverQueued;
          expect(dmTsOf(yield* receiptOf(receipt.id))).toBe("1.000100");
          yield* send;
          yield* send;
          expect(new Set(queue.enqueued.map(({ group }) => group))).toEqual(
            new Set([`notice:${receipt.id}`])
          );
          yield* deliverQueued;
          expect(slack.posted).toHaveLength(1);
        })
    );

    it.effect("NT-08: a recipient with no Slack account is a logged skip", () =>
      Effect.gen(function* () {
        const { outsider } = yield* slackTeam("nt-no-account");
        const { append } = yield* runFor(outsider);
        yield* append(state("needs_input"));
        const exits = yield* deliverQueued;
        expect(exits.map(Exit.isSuccess)).toEqual([true]);
        expect(slack.posted).toEqual([]);
        expect((yield* inbox(outsider)).map(({ title }) => title)).toEqual([
          "Scripted needs you · Fix invite links",
        ]);
      })
    );

    it.effect(
      "a template's own blocks replace the generic DM when its renderer has them",
      () =>
        Effect.gen(function* () {
          const { send } = yield* needsYou("nt-blocks");
          yield* send;
          const drafted = { text: "Draft ready", blocks: [] };
          templateBlocks.message = Option.some(drafted);
          yield* deliverQueued;
          expect(slack.posted.map(({ message }) => message)).toEqual([drafted]);
        })
    );

    it.effect("NT-09: a rate-limited post is retried into one DM", () =>
      Effect.gen(function* () {
        const { send } = yield* needsYou("nt-rate");
        yield* send;
        slack.failures.push(
          new RateLimited({ retryAfter: Duration.millis(10) }),
          new RateLimited({ retryAfter: Duration.millis(10) })
        );
        yield* deliverQueued;
        expect(slack.posted).toHaveLength(1);
      })
    );

    it.effect(
      "NT-10, NT-11: a refused DM or an uninstalled bot is logged and the in-app notice stays",
      () =>
        Effect.gen(function* () {
          const { send, maya } = yield* needsYou("nt-refused");
          const receipt = yield* send;
          const job = { _tag: "DeliverNotice" as const, receiptId: receipt.id };
          const delivery = yield* NoticeDelivery;
          for (const reason of [
            "cannot_dm_bot",
            "not_in_channel",
            "installSlackConnect",
          ]) {
            slack.failures.push(new Rejected({ reason }));
            yield* delivery.deliver(job);
          }
          expect(slack.posted).toEqual([]);
          expect(dmTsOf(yield* receiptOf(receipt.id))).toBeUndefined();
          expect((yield* inbox(maya)).map(({ title }) => title)).toEqual([
            "Needs you",
          ]);
        })
    );

    it.effect("NT-13: fifty exempt notices never use up the allowance", () =>
      Effect.gen(function* () {
        const { owner, maya } = yield* slackTeam("nt-exempt");
        const notices = yield* AmbientNotices;
        const receipts = yield* ReceiptStore;
        const exempt = NoticeTemplate.literals.filter(
          (template) => !isBudgeted(template)
        );
        yield* Effect.forEach(
          Array.from({ length: 50 }, (_, index) => index),
          (index) =>
            notices.send(
              owner,
              { stepKey: `exempt:${index}` },
              Effect.succeed(
                draftFor(
                  maya.memberId,
                  maya.userId,
                  exempt[index % exempt.length] ?? "agent_report"
                )
              )
            ),
          { discard: true }
        );
        expect(yield* receipts.noticesSince(maya.userId, new Date(0))).toBe(0);
        yield* notices.send(
          owner,
          { stepKey: "exempt:budgeted" },
          Effect.succeed(draftFor(maya.memberId, maya.userId, "fyi"))
        );
        expect(yield* receipts.noticesSince(maya.userId, new Date(0))).toBe(1);
      })
    );

    it.effect(
      "NT-14: any interleaving of budgeted and exempt notices counts only the budgeted ones, up to the limit",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-budget");
          const notices = yield* AmbientNotices;
          const receipts = yield* ReceiptStore;
          const run = Runtime.runPromise(yield* Effect.runtime());
          let round = 0;
          yield* Effect.promise(() =>
            assertAsyncProperty(
              fc.asyncProperty(
                fc.array(fc.constantFrom(...NoticeTemplate.literals), {
                  maxLength: 8,
                }),
                (templates) =>
                  run(
                    Effect.gen(function* () {
                      round += 1;
                      const recipient = `user_budget_${round}`;
                      const sent = yield* Effect.forEach(
                        templates,
                        (template, index) =>
                          Effect.either(
                            notices.send(
                              owner,
                              { stepKey: `budget:${round}:${index}` },
                              Effect.succeed(
                                draftFor(owner.memberId, recipient, template)
                              )
                            )
                          )
                      );
                      const budgeted = templates.filter(isBudgeted).length;
                      const refused = sent.filter(
                        (result) => result._tag === "Left"
                      ).length;
                      expect(refused).toBe(Math.max(0, budgeted - 2));
                      expect(
                        yield* receipts.noticesSince(recipient, new Date(0))
                      ).toBe(Math.min(budgeted, 2));
                    })
                  )
              ),
              { runs: BUDGET_RUNS }
            )
          );
        })
    );

    it.effect(
      "NT-15, RS-09: the inbox shows run, pause and message notices, with run text built on read",
      () =>
        Effect.gen(function* () {
          const { owner, maya, message } = yield* slackTeam("nt-window");
          const effects = yield* AmbientEffects;
          yield* effects.notify(
            owner,
            { ...message, who: maya.memberId, template: "fyi" },
            step("window:fyi")
          );
          const { row, append } = yield* runFor(maya);
          yield* Effect.flatMap(RunStore, (store) =>
            store.release(row.id, "nobody", false)
          );
          yield* append(reported("Invite links now survive a refresh"));
          yield* append(state("done"));
          const trigger = yield* triggerOf(owner);
          yield* Effect.flatMap(AmbientNotices, (notices) =>
            notices.send(
              owner,
              { stepKey: `trigger:${trigger.id}:paused:1` },
              Effect.succeed({
                effect: {
                  _tag: "Notify" as const,
                  subject: { _tag: "ChatMember" as const, member: "U0OWNER" },
                  who: owner.memberId,
                  template: "trigger_paused" as const,
                  triggerId: trigger.id,
                  pauseReason: "key_broken" as const,
                },
                recipientId: maya.userId,
                target: { _tag: "ChatMember" as const, member: "U0OWNER" },
              })
            )
          );
          const shown = yield* inbox(maya);
          expect(
            shown.map(({ title, body, path, reason }) => ({
              title,
              body,
              path,
              reason,
            }))
          ).toEqual([
            {
              title: "For you to see",
              body: "From Avazal",
              path: expect.stringContaining(message.conversationId),
              reason: "agent",
            },
            {
              title: "Scripted finished · Fix invite links",
              body: "Invite links now survive a refresh",
              path: `/w/agents?run=${row.id}`,
              reason: "agent",
            },
            {
              title: "Support bugs paused",
              body: "Key revoked",
              path: `/w/settings/triggers?trigger=${trigger.id}`,
              reason: "agent",
            },
          ]);
          const stored = yield* Effect.flatMap(Database, (db) =>
            Effect.promise(() =>
              db
                .select({ effect: ambientReceipt.effect })
                .from(ambientReceipt)
                .where(eq(ambientReceipt.runId, row.id))
            )
          );
          expect(JSON.stringify(stored)).not.toContain("Invite links");
        })
    );

    it.effect(
      "NT-16: a run whose transcript is gone falls back to the outcome's line",
      () =>
        Effect.gen(function* () {
          const { maya } = yield* slackTeam("nt-gone");
          const { row, append } = yield* runFor(maya);
          yield* append(reported("Invite links now survive a refresh"));
          yield* append(state("done"));
          yield* Effect.flatMap(Database, (db) =>
            Effect.promise(() =>
              db
                .delete(agentRunEvent)
                .where(
                  and(
                    eq(agentRunEvent.organizationId, maya.organizationId),
                    eq(agentRunEvent.runId, row.id)
                  )
                )
            )
          );
          expect((yield* inbox(maya)).map(({ body }) => body)).toEqual([
            "Ready for you to review",
          ]);
        })
    );

    it.effect(
      "NT-18: undoing a delivered notice withdraws it in the app and leaves the DM",
      () =>
        Effect.gen(function* () {
          const { send, maya } = yield* needsYou("nt-undo");
          const receipt = yield* send;
          yield* deliverQueued;
          yield* Effect.flatMap(AmbientEffects, (effects) =>
            effects.undo(maya, receipt.id)
          );
          expect(yield* inbox(maya)).toEqual([]);
          expect(slack.posted).toHaveLength(1);
          const undone = yield* receiptOf(receipt.id);
          expect(undone.undoneAt).toBeDefined();
          expect(dmTsOf(undone)).toBe("1.000100");
          yield* Effect.flatMap(NoticeDelivery, (delivery) =>
            delivery.deliver({ _tag: "DeliverNotice", receiptId: receipt.id })
          );
          expect(slack.posted).toHaveLength(1);
        })
    );

    it.effect("NT-19: a notice undone before its job runs sends no DM", () =>
      Effect.gen(function* () {
        const { send, maya } = yield* needsYou("nt-undone");
        const receipt = yield* send;
        yield* Effect.flatMap(AmbientEffects, (effects) =>
          effects.undo(maya, receipt.id)
        );
        yield* deliverQueued;
        expect(slack.posted).toEqual([]);
      })
    );

    it.effect(
      "NT-20: a trigger pause takes the one delivery path, once per pause, and DMs its owner",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-pause");
          const trigger = yield* triggerOf(owner);
          const paused = {
            owner,
            trigger,
            reason: "key_broken" as const,
            since: new Date(),
          };
          const notices = yield* TriggerNotices;
          yield* notices.paused(paused);
          yield* notices.paused(paused);
          expect(
            new Set(
              queue.enqueued.map(({ job }) =>
                job._tag === "DeliverNotice" ? job.receiptId : job._tag
              )
            ).size
          ).toBe(1);
          yield* deliverQueued;
          expect(
            slack.posted.map(({ to, message }) => [
              to.userExternalId,
              message.text,
            ])
          ).toEqual([[x("U0OWNER"), "Support bugs paused"]]);
          expect((yield* inbox(owner)).map(({ title }) => title)).toEqual([
            "Support bugs paused",
          ]);
        })
    );

    it.effect(
      "NT-21: a trigger pause with the queue down still succeeds and keeps its receipt",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-pause-queue-down");
          const trigger = yield* triggerOf(owner);
          queue.crashNext = true;
          yield* Effect.flatMap(TriggerNotices, (notices) =>
            notices.paused({
              owner,
              trigger,
              reason: "key_broken",
              since: new Date(),
            })
          );
          expect(queue.enqueued).toEqual([]);
          expect((yield* inbox(owner)).map(({ title }) => title)).toEqual([
            "Support bugs paused",
          ]);
        })
    );

    it.effect(
      "NT-22: a turn-on ask with the queue down still succeeds and keeps its receipt",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-turn-on-queue-down");
          const trigger = yield* triggerOf(owner);
          const notices = yield* TriggerNotices;
          const savedAt = new Date();
          queue.crashNext = true;
          yield* notices.turnOn(owner, trigger, savedAt);
          expect(queue.enqueued).toEqual([]);
          yield* notices.turnOn(owner, trigger, savedAt);
          expect(queue.enqueued.map(({ job }) => job._tag)).toEqual([
            "DeliverNotice",
          ]);
        })
    );

    it.effect(
      "NT-23: a notice whose enqueue failed is resent by the next sweep and DMs once",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-resend");
          const trigger = yield* triggerOf(owner);
          const stuck = yield* stuckNotice(owner, trigger.id, 1);
          expect(yield* sweep(stuck.id)).toEqual([]);
          yield* aged(stuck.id, 5);
          const resent = yield* sweep(stuck.id);
          expect(resent.map(({ id }) => id)).toEqual([stuck.id]);
          yield* deliverAll(resent);
          expect(yield* sweep(stuck.id)).toEqual([]);
          expect(slack.posted).toHaveLength(1);
          expect(dmTsOf(yield* receiptOf(stuck.id))).toBeDefined();
        })
    );

    it.effect(
      "NT-27: an urgent notice whose enqueue failed is resent by the same sweep and DMs once",
      () =>
        Effect.gen(function* () {
          const { maya, message } = yield* slackTeam("nt-resend-urgent");
          yield* Effect.flatMap(ChatPreferencesStore, (preferences) =>
            preferences.set(maya, {
              notices: {
                ...DEFAULT_NOTICE_SETTINGS,
                urgent: { ...DEFAULT_NOTICE_SETTINGS.urgent, slackDm: true },
              },
            })
          );
          const urgent = yield* stuckUrgent(maya, {
            source: "chat",
            conversationId: message.conversationId,
            id: message.messageId,
          });
          yield* aged(urgent.id, 5);
          const resent = yield* sweep(urgent.id);
          expect(resent.map(({ id }) => id)).toEqual([urgent.id]);
          yield* deliverAll(resent);
          expect(yield* sweep(urgent.id)).toEqual([]);
          expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
            x("U0MAYA"),
          ]);
        })
    );

    it.effect("NT-24: a notice that was queued is never resent", () =>
      Effect.gen(function* () {
        const { owner } = yield* slackTeam("nt-resend-queued");
        const trigger = yield* triggerOf(owner);
        const sent = yield* pausedNotice(owner, trigger.id, 1);
        expect(queue.enqueued.map(({ id }) => id)).toEqual([sent.id]);
        yield* aged(sent.id, 5);
        expect(yield* sweep(sent.id)).toEqual([]);
      })
    );

    it.effect("NT-25: a delivered notice is never resent", () =>
      Effect.gen(function* () {
        const { owner } = yield* slackTeam("nt-resend-delivered");
        const trigger = yield* triggerOf(owner);
        const sent = yield* pausedNotice(owner, trigger.id, 1);
        yield* deliverAll(queue.enqueued.splice(0));
        expect(slack.posted).toHaveLength(1);
        yield* unmarked(sent.id);
        yield* aged(sent.id, 5);
        expect(yield* sweep(sent.id)).toEqual([]);
        expect(slack.posted).toHaveLength(1);
      })
    );

    it.effect(
      "NT-26: the sweep leaves undone and day-old notices alone and DMs only the notice's own recipient",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("nt-resend-leaks");
          const trigger = yield* triggerOf(owner);
          const undone = yield* stuckNotice(owner, trigger.id, 1);
          yield* Effect.flatMap(ReceiptStore, (receipts) =>
            receipts.undo(
              owner.organizationId,
              undone.id,
              owner.userId,
              new Date()
            )
          );
          const stale = yield* stuckNotice(owner, trigger.id, 2);
          yield* aged(undone.id, 5);
          yield* aged(stale.id, 25 * 60);
          expect(yield* sweep(undone.id)).toEqual([]);
          expect(yield* sweep(stale.id)).toEqual([]);

          const other = yield* team("nt-resend-other", "slack");
          const theirTrigger = yield* triggerOf(other.owner);
          const theirs = yield* stuckNotice(other.owner, theirTrigger.id, 1);
          yield* aged(theirs.id, 5);
          yield* deliverAll(yield* sweep(theirs.id));
          expect(slack.posted.map(({ to }) => to.workspaceId)).toEqual([
            other.workspaceId,
          ]);
        })
    );

    it.effect("RS-03: a run that asks twice sends two asks", () =>
      Effect.gen(function* () {
        const { maya } = yield* slackTeam("rs-asks");
        const { row, append } = yield* runFor(maya);
        yield* append(state("needs_input"));
        yield* append(state("working"));
        yield* append(state("needs_input"));
        expect(yield* stepKinds(row.id)).toEqual(["asks", "asks"]);
        yield* deliverQueued;
        expect(slack.posted.map(({ message }) => message.text)).toEqual([
          "Scripted needs you · Fix invite links",
          "Scripted needs you · Fix invite links",
        ]);
      })
    );

    it.effect(
      "RS-04: a failed run and its retry send failed, then finished",
      () =>
        Effect.gen(function* () {
          const { maya } = yield* slackTeam("rs-retry");
          const failed = yield* runFor(maya);
          yield* failed.append(state("failed"));
          const retried = yield* runFor(maya);
          yield* retried.append(state("review"), state("done"));
          expect([
            ...(yield* stepKinds(failed.row.id)),
            ...(yield* stepKinds(retried.row.id)),
          ]).toEqual(["failed", "finished"]);
        })
    );

    it.effect(
      "RS-07, RS-08: a trigger run's empty finish says nothing, its asks and failures notify its owner once",
      () =>
        Effect.gen(function* () {
          const { owner } = yield* slackTeam("rs-trigger");
          const trigger = yield* triggerOf(owner);
          const quiet = yield* runFor(owner, trigger.id);
          yield* quiet.append(state("done"));
          const asking = yield* runFor(owner, trigger.id);
          yield* asking.append(state("needs_input"));
          const failing = yield* runFor(owner, trigger.id);
          yield* failing.append(state("failed"));
          const reporting = yield* runFor(owner, trigger.id);
          yield* reporting.append(reported("Found it"), state("done"));

          expect(yield* runReceipts(asking.row.id)).toHaveLength(1);
          expect((yield* inbox(owner)).map(({ title }) => title)).toEqual([
            "Scripted needs you · Fix invite links",
            "Scripted failed · Fix invite links",
            "Scripted finished · Fix invite links",
          ]);
          yield* deliverQueued;
          expect(slack.posted).toHaveLength(3);
        })
    );
  }
);

const draftFor = (
  who: MemberId,
  recipientId: string,
  template: NoticeTemplate
) => {
  const subject = {
    _tag: "Avazal" as const,
    id: "arun_budget" as const,
    message: null,
    thread: null,
  };
  return {
    effect: { _tag: "Notify" as const, subject, who, template },
    recipientId,
    target: subject,
  };
};
