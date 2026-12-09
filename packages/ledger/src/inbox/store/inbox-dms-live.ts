import { Listener } from "@avazal/db-client/listener";
import { JevMeter } from "@avazal/jev/jev-meter";
import {
  Array as Arr,
  Cache,
  Config,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
} from "effect";
import { writeMessage } from "../../agent/agent-message";
import { AgentTurn } from "../../agent/agent-turn";
import { now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { OrganizationId } from "../../schema/ids";
import type { InboxItem } from "../../schema/inbox";
import { MAX_INBOX_PAGE } from "../../schema/inbox-list";
import { canDm } from "../../sources/slack/store/connection-repository";
import { followTail } from "../../store/tail-follower";
import { Viewer } from "../../store/viewer";
import { readWatermark } from "../../store/watermark";
import { deliver, notSent } from "../../triggers/delivery";
import { ME } from "../../triggers/destinations";
import { slackPermalink } from "../../triggers/slack-permalink";
import { SlackSender } from "../../triggers/slack-sender";
import { TriggerConfig } from "../../triggers/trigger-config";
import { InboxDms } from "../inbox-dms";
import { InboxStore } from "../inbox-store";
import { PUSH_ITEMS, pushMessage } from "../push/push-message";
import {
  awaitingSettlement,
  DEFAULT_POLICY,
  type PushMode,
  planPushes,
  pushModeOf,
  pushReason,
} from "../push/push-plan";
import {
  claimDms,
  markDigested,
  pushHistory,
  realtimeSince,
  recordHolds,
  type Subscriber,
  settleDms,
  subscribers,
} from "./dms-repository";

const PushConfig = Config.all({
  digestHour: Config.integer("LEDGER_DIGEST_HOUR").pipe(
    Config.withDefault(DEFAULT_POLICY.digestHour)
  ),
  realtimePerHour: Config.integer("LEDGER_REALTIME_PUSHES_PER_HOUR").pipe(
    Config.withDefault(DEFAULT_POLICY.realtimePerHour)
  ),
});

const ZONE_TTL = Duration.hours(6);
const HOUR = Duration.toMillis(Duration.hours(1));
const PERMALINK_CONCURRENCY = 4;
const AGENT_UNAVAILABLE = "agent_unavailable";

export const InboxDmsLive = Layer.effect(
  InboxDms,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const store = yield* InboxStore;
    const sender = yield* SlackSender;
    const agent = yield* AgentTurn;
    const meter = yield* JevMeter;
    const { retries, backoff, site } = yield* TriggerConfig;
    const policy = { ...DEFAULT_POLICY, ...(yield* PushConfig) };
    const zones = yield* Cache.make({
      capacity: 10_000,
      timeToLive: ZONE_TTL,
      lookup: (key: string) => {
        const [orgId = "", ownerId = ""] = key.split("|");
        return sender.zone({ orgId, ownerId });
      },
    });

    const needsYou = (subscriber: Subscriber) =>
      store.list({ group: "needsYou", limit: MAX_INBOX_PAGE }).pipe(
        Effect.provideService(Viewer, {
          orgId: OrganizationId.make(subscriber.org_id),
          principal: subscriber.person_id,
          person: subscriber.person_id,
        }),
        Effect.map(({ items }) =>
          items.filter(
            ({ lastAskedAt }) =>
              DateTime.toEpochMillis(lastAskedAt) >= subscriber.since
          )
        )
      );

    const push = (
      subscriber: Subscriber,
      mode: PushMode,
      items: readonly InboxItem[],
      at: Date
    ) =>
      Effect.gen(function* () {
        const claimed = new Set(
          yield* claimDms(
            db,
            subscriber,
            items.map(({ ask }) => ask),
            mode,
            at
          )
        );
        const sending = items.filter(({ ask }) => claimed.has(ask));
        if (sending.length === 0) {
          return 0;
        }
        const asks = sending.map(({ ask }) => ask);
        const owner = {
          orgId: subscriber.org_id,
          ownerId: subscriber.person_id,
        };
        const sources = yield* Effect.forEach(
          sending.slice(0, PUSH_ITEMS),
          ({ ask, openUrl }) =>
            Effect.map(slackPermalink(sender, owner, openUrl), (url) =>
              Option.map(url, (found) => [ask, found] as const)
            ),
          { concurrency: PERMALINK_CONCURRENCY }
        );
        const text = yield* writeMessage(agent, meter, {
          address: `${pushReason(mode)}:${subscriber.person_id}:${at.getTime()}`,
          orgId: subscriber.org_id,
          ...pushMessage(mode, sending, new Map(Arr.getSomes(sources)), site),
        });
        const [only] = sending;
        const settlement = Option.isNone(text)
          ? notSent(AGENT_UNAVAILABLE)
          : yield* deliver(
              sender.send({
                ...owner,
                destination: ME,
                reason: pushReason(mode),
                refs: asks,
                text: text.value,
                unfurl: sending.length === 1 && only?.place.source === "slack",
              }),
              retries,
              backoff
            );
        yield* Effect.flatMap(now, (settledAt) =>
          settleDms(db, subscriber, asks, settlement, settledAt)
        );
        return sending.length;
      });

    const notify = (subscriber: Subscriber) =>
      Effect.gen(function* () {
        const { org_id: orgId, person_id: person } = subscriber;
        if (!(yield* canDm(db, orgId, person))) {
          return 0;
        }
        const beforeList = yield* readWatermark(db, orgId);
        const items = yield* needsYou(subscriber);
        const history = yield* pushHistory(
          db,
          subscriber,
          items.map(({ ask }) => ask),
          beforeList
        );
        const at = yield* now;
        const plan = planPushes(
          items,
          history,
          {
            now: at.getTime(),
            zone: yield* zones.get(`${orgId}|${person}`),
            quietUntil: subscriber.quiet_until,
            digestedAt: subscriber.digested_at,
            realtimeLastHour: yield* realtimeSince(
              db,
              subscriber,
              new Date(at.getTime() - HOUR)
            ),
          },
          policy
        );
        yield* recordHolds(
          db,
          subscriber,
          plan.held.map(({ item, reason }) => ({
            ask: item.ask,
            mode: pushModeOf(item),
            reason,
          })),
          at
        );
        const realtime = yield* push(subscriber, "realtime", plan.realtime, at);
        if (plan.digest === undefined) {
          return realtime;
        }
        const digest = yield* push(subscriber, "digest", plan.digest, at);
        if (digest > 0 && !plan.held.some(awaitingSettlement)) {
          yield* markDigested(db, subscriber, at);
        }
        return realtime + digest;
      }).pipe(
        Effect.catchAll((error) =>
          Effect.as(Effect.logWarning("inbox DMs failed", error), 0)
        ),
        Effect.annotateLogs({ orgId: subscriber.org_id }),
        Effect.withSpan("InboxDms.notify")
      );

    const runOnce = Effect.flatMap(subscribers(db), (found) =>
      Effect.map(Effect.forEach(found, notify), (counts) =>
        counts.reduce((sum, count) => sum + count, 0)
      )
    ).pipe(Effect.withSpan("InboxDms.runOnce"));

    const run = followTail(listener, runOnce, "inbox DM pass failed").pipe(
      Effect.withSpan("InboxDms.run")
    );

    return InboxDms.of({ runOnce, run });
  })
);

export const InboxDmsWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(InboxDms, (dms) => Effect.forkScoped(dms.run))
);
