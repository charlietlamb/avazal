import { expect } from "bun:test";
import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { ambientReceipt, chatWorkspace } from "@avazal/db/schema";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_NOTICE_SETTINGS,
  noticeRoute,
} from "@avazal/schema/chat/notices/notice-settings";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq, like } from "drizzle-orm";
import {
  Array as Arr,
  Effect,
  Layer,
  Logger,
  Metric,
  MetricState,
} from "effect";
import { LabelArrivalsLive } from "../../src/services/assistant/label-arrivals";
import { NoticeDelivery } from "../../src/services/notices/deliver-notice";
import {
  AmbientNotices,
  budgetExceeded,
} from "../../src/services/notices/notices";
import { arrivalWorld, mentionOf } from "../assistant/arrival-world";
import { owedTestLayer } from "../assistant/owed-test-layer";
import {
  EffectsTestLive,
  queue,
  resetFakes,
  slack,
  step,
  x,
} from "../support/effects-harness";

const NOTICE_LIMIT = 2;

const live = LabelArrivalsLive.pipe(
  Layer.provideMerge(
    Layer.merge(
      owedTestLayer(50, [
        ["AMBIENT_URGENT_LIVE", "true"],
        ["AMBIENT_NOTICES_PER_PERSON", String(NOTICE_LIMIT)],
      ]),
      EffectsTestLive
    )
  )
);

const captured = <A, E, R>(effect: Effect.Effect<A, E, R>) => {
  const lines: string[] = [];
  const capture = Logger.map(Logger.logfmtLogger, (line) => {
    lines.push(line);
  });
  return Effect.map(
    effect.pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture))),
    () => lines
  );
};

const sessionOf = (member: Member) => ({
  organizationId: member.organizationId,
  userId: member.userId,
});

const budgetCount = Effect.map(Metric.value(budgetExceeded), (state) =>
  Number(MetricState.isCounterState(state) ? state.count : 0)
);

const slackWorkspace = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(chatWorkspace)
        .set({ provider: "slack" })
        .where(eq(chatWorkspace.organizationId, organizationId))
    )
  );

const urgentReceipts = (organizationId: string, userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ stepKey: ambientReceipt.stepKey })
        .from(ambientReceipt)
        .where(
          and(
            eq(ambientReceipt.organizationId, organizationId),
            like(ambientReceipt.stepKey, `urgent:%:${userId}`)
          )
        )
    )
  );

const deliveries = () =>
  queue.enqueued.filter(({ job }) => job._tag === "DeliverNotice");

const deliverQueued = Effect.gen(function* () {
  const delivery = yield* NoticeDelivery;
  yield* Effect.forEach(
    queue.enqueued.splice(0),
    ({ job }) =>
      job._tag === "DeliverNotice" ? delivery.deliver(job) : Effect.void,
    { discard: true }
  );
});

const inbox = (member: Member) =>
  Effect.flatMap(SentNotices, (sent) =>
    sent.between(sessionOf(member), new Date(0), new Date(Date.now() + 60_000))
  );

const slackDm = (member: Member, on: boolean) =>
  Effect.flatMap(ChatPreferencesStore, (preferences) =>
    preferences.set(member, {
      notices: {
        ...DEFAULT_NOTICE_SETTINGS,
        urgent: { ...DEFAULT_NOTICE_SETTINGS.urgent, slackDm: on },
      },
    })
  );

const urgentWorld = (slug: string, provider: "sandbox" | "slack" = "slack") =>
  Effect.gen(function* () {
    yield* resetFakes;
    const w = yield* arrivalWorld(slug, 4);
    if (provider === "slack") {
      yield* slackWorkspace(w.organizationId);
    }
    yield* w.open("C0ENG", "channel", [0, 1, 2, 3].map(w.external));
    const said = yield* w.ask("C0ENG", w.external(0), "prod is down", {
      incident: true,
      mentions: [mentionOf(w.external(1))],
    });
    return { w, said, recipient: Arr.unsafeGet(w.people, 1) };
  });

it.live(live, 120_000)("urgent notices: integrity", (it) => {
  it.effect(
    "UR-04: the same label delivered twice, one after the other, stores one receipt under the urgent step key",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-04-seq");
        yield* w.arrive(said);
        expect(deliveries()).toHaveLength(1);
        yield* w.arrive(said);
        yield* w.arrive(said);
        const stored = yield* urgentReceipts(
          w.organizationId,
          recipient.userId
        );
        expect(stored.map(({ stepKey }) => stepKey)).toEqual([
          stepKeys.urgent(
            said.ref.conversationId,
            said.ref.id,
            recipient.userId
          ),
        ]);
        expect(yield* w.urgentTo(said)).toEqual([recipient.userId]);
        expect(new Set(deliveries().map(({ id }) => id)).size).toBe(1);
        yield* deliverQueued;
        expect(slack.posted).toHaveLength(0);
      })
  );

  it.effect(
    "UR-04: ten arrivals of the same label at the same instant store one receipt and one DM",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-04-par");
        yield* slackDm(recipient, true);
        yield* Effect.all(
          Arr.range(1, 10).map(() => w.arrive(said)),
          { concurrency: "unbounded", discard: true }
        );
        const stored = yield* urgentReceipts(
          w.organizationId,
          recipient.userId
        );
        expect(stored).toHaveLength(1);
        expect(deliveries().length).toBeGreaterThanOrEqual(1);
        expect(new Set(deliveries().map(({ id }) => id)).size).toBe(1);
        yield* deliverQueued;
        yield* deliverQueued;
        expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
          w.external(1),
        ]);
      })
  );

  it.effect(
    "UR-05: a recipient at the notice budget gets no urgent receipt and no job, the refusal is logged and counted, a recipient under it still gets theirs",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const w = yield* arrivalWorld("ur-05", 4);
        yield* w.open("C0ENG", "channel", [0, 1, 2, 3].map(w.external));
        const capped = Arr.unsafeGet(w.people, 1);
        const fresh = Arr.unsafeGet(w.people, 2);
        const notices = yield* AmbientNotices;
        yield* Effect.forEach(Arr.range(1, NOTICE_LIMIT), (n) =>
          notices.send(
            capped,
            step(`ur-05:fyi:${n}`),
            Effect.succeed({
              effect: {
                _tag: "Notify" as const,
                subject: {
                  _tag: "Avazal" as const,
                  id: "arun_budget" as const,
                  message: null,
                  thread: null,
                },
                who: capped.memberId,
                template: "fyi" as const,
              },
              recipientId: capped.userId,
              target: {
                _tag: "Avazal" as const,
                id: "arun_budget" as const,
                message: null,
                thread: null,
              },
            })
          )
        );
        const queuedBefore = new Set(deliveries().map(({ id }) => id)).size;
        const before = yield* budgetCount;
        const said = yield* w.ask("C0ENG", w.external(0), "prod is down", {
          incident: true,
          mentions: [mentionOf(w.external(1)), mentionOf(w.external(2))],
        });
        const lines = yield* captured(w.arrive(said));
        expect(yield* w.urgentTo(said)).toEqual([fresh.userId]);
        expect(yield* urgentReceipts(w.organizationId, capped.userId)).toEqual(
          []
        );
        expect(deliveries()).toHaveLength(queuedBefore + 1);
        expect(
          lines.filter((line) => line.includes("urgent notice over budget"))
        ).toHaveLength(1);
        expect((yield* budgetCount) - before).toBe(1);
        const again = yield* captured(w.arrive(said));
        expect(new Set(deliveries().map(({ id }) => id)).size).toBe(
          queuedBefore + 1
        );
        expect(
          again.filter((line) => line.includes("urgent notice over budget"))
        ).toHaveLength(1);
      })
  );

  it.effect(
    "UR-06: with Slack DM off the urgent ask reaches the app inbox and posts no DM",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-06-off");
        yield* slackDm(recipient, false);
        yield* w.arrive(said);
        yield* deliverQueued;
        expect(slack.posted).toEqual([]);
        expect((yield* inbox(recipient)).map(({ reason }) => reason)).toEqual([
          "urgent",
        ]);
      })
  );

  it.effect(
    "UR-06: with Slack DM on the urgent ask posts exactly one DM to the recipient, however often it is delivered",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-06-on");
        yield* slackDm(recipient, true);
        yield* w.arrive(said);
        const jobs = [...queue.enqueued];
        yield* deliverQueued;
        queue.enqueued.push(...jobs);
        yield* deliverQueued;
        expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
          w.external(1),
        ]);
        expect(slack.posted[0]?.message.text).toBe("Urgent");
        expect((yield* inbox(recipient)).map(({ reason }) => reason)).toEqual([
          "urgent",
        ]);
      })
  );

  it.effect(
    "UR-11: with the default settings the urgent ask is one native in-app notice and no DM",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-11");
        const preferences = yield* Effect.flatMap(ChatPreferencesStore, (p) =>
          p.get(recipient)
        );
        expect(preferences.notices.urgent.slackDm).toBe(false);
        yield* w.arrive(said);
        yield* deliverQueued;
        const seen = yield* inbox(recipient);
        expect(seen.map(({ reason }) => reason)).toEqual(["urgent"]);
        expect(
          noticeRoute(
            preferences.notices.urgent,
            preferences.desktopNotifications
          )
        ).toEqual({ delivery: "native", inApp: true });
        expect(slack.posted).toEqual([]);
        expect(yield* w.urgentTo(said)).toEqual([recipient.userId]);
      })
  );

  it.effect(
    "UR-12: a recipient who left the channel before delivery gets no DM and no notice, and the skip is logged",
    () =>
      Effect.gen(function* () {
        const { w, said, recipient } = yield* urgentWorld("ur-12");
        yield* slackDm(recipient, true);
        yield* w.arrive(said);
        expect(yield* inbox(recipient)).toHaveLength(1);
        const db = yield* Database;
        const [workspace] = yield* Effect.promise(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, w.organizationId))
        );
        yield* Effect.flatMap(ChatStore, (store) =>
          store.apply(toWorkspaceId(workspace?.id ?? ""), [
            {
              _tag: "MembershipSet",
              conversationId: x("C0ENG"),
              memberId: w.external(1),
              state: "left",
              at: new Date(),
            },
          ])
        );
        const lines = yield* captured(deliverQueued);
        expect(slack.posted).toEqual([]);
        expect(yield* inbox(recipient)).toEqual([]);
        expect(
          lines.filter((line) => line.includes("notice not sent as a DM"))
        ).toHaveLength(1);
        expect(lines.join("\n")).toContain("nothing to show");
      })
  );
});
