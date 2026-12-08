import { Listener } from "@avazal/db-client/listener";
import { DateTime, Effect, Layer } from "effect";
import { now } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { OrganizationId } from "../../schema/ids";
import { MAX_INBOX_PAGE } from "../../schema/inbox-list";
import { canDm } from "../../sources/slack/store/connection-repository";
import { followTail } from "../../store/tail-follower";
import { Viewer } from "../../store/viewer";
import { deliver } from "../../triggers/delivery";
import { ME } from "../../triggers/destinations";
import { SlackSender } from "../../triggers/slack-sender";
import { TriggerConfig } from "../../triggers/trigger-config";
import { inboxDmText, inboxDmUrl } from "../dm-text";
import { InboxDms } from "../inbox-dms";
import { InboxStore } from "../inbox-store";
import {
  claimDms,
  type Subscriber,
  settleDm,
  subscribers,
} from "./dms-repository";

const SEND_CONCURRENCY = 4;

export const InboxDmsLive = Layer.effect(
  InboxDms,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const store = yield* InboxStore;
    const sender = yield* SlackSender;
    const { retries, backoff, site } = yield* TriggerConfig;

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

    const notify = (subscriber: Subscriber) =>
      Effect.gen(function* () {
        const { org_id: orgId, person_id: person } = subscriber;
        if (!(yield* canDm(db, orgId, person))) {
          return 0;
        }
        const items = yield* needsYou(subscriber);
        const claimed = new Set(
          yield* claimDms(
            db,
            subscriber,
            items.map(({ ask }) => ask),
            yield* now
          )
        );
        yield* Effect.forEach(
          items.filter(({ ask }) => claimed.has(ask)),
          (item) =>
            deliver(
              sender.send({
                orgId,
                ownerId: person,
                destination: ME,
                text: inboxDmText(item, inboxDmUrl(site, item.ask)),
              }),
              retries,
              backoff
            ).pipe(
              Effect.flatMap((settlement) =>
                Effect.flatMap(now, (at) =>
                  settleDm(db, subscriber, item.ask, settlement, at)
                )
              )
            ),
          { concurrency: SEND_CONCURRENCY, discard: true }
        );
        return claimed.size;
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
