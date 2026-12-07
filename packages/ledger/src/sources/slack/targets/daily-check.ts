import { Context, Duration, Effect, Layer, Schedule } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { isSlackFailure } from "../api/slack-api";
import { ChannelCheck } from "../lifecycle/channel-check";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import { SlackChannels } from "../store/slack-channels";
import { SlackTargetsStore } from "../store/slack-targets-store";

const CHECK_EVERY = Duration.days(1);
const SWEEP_EVERY = Duration.hours(1);
const BATCH = 50;

export class DailyCheck extends Context.Tag("@avazal/ledger/DailyCheck")<
  DailyCheck,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const DailyCheckLive = Layer.effect(
  DailyCheck,
  Effect.gen(function* () {
    const store = yield* SlackTargetsStore;
    const check = yield* ChannelCheck;
    const lifecycle = yield* SlackLifecycle;
    const channels = yield* SlackChannels;

    const runOnce = Effect.gen(function* () {
      const due = yield* store.dueChecks(CHECK_EVERY, BATCH);
      yield* Effect.forEach(
        due,
        (item) => {
          const install = { orgId: item.org_id, sourceId: item.source_id };
          return check
            .verdict(item.org_id, item.source_id, item.channel_id)
            .pipe(
              Effect.flatMap((verdict) =>
                verdict === "private"
                  ? lifecycle.shredChannel(install, item.channel_id)
                  : (verdict === "shared"
                      ? lifecycle.pause(install, item.channel_id, "shared")
                      : Effect.void
                    ).pipe(
                      Effect.zipRight(
                        channels.stamp(
                          item.org_id,
                          item.source_id,
                          item.channel_id
                        )
                      )
                    )
              ),
              Effect.catchIf(isSlackFailure, (failure) =>
                lifecycle.unsettled(install, failure)
              ),
              Effect.annotateLogs({ sourceId: item.source_id })
            );
        },
        { discard: true }
      );
      return due.length;
    }).pipe(Effect.withSpan("DailyCheck.runOnce"));

    const run = runOnce.pipe(
      Effect.catchAll((error) =>
        Effect.logWarning("daily check failed", error)
      ),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY))
    ) as Effect.Effect<never>;

    return DailyCheck.of({ runOnce, run });
  })
);
