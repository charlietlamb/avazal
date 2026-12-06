import { Effect, Layer } from "effect";
import { SlackPeopleLive } from "./api/slack-people";
import { BackfillRunner, BackfillRunnerLive } from "./backfill/backfill-runner";
import { SlackDoorLive } from "./door/slack-door";
import { SlackOAuthLive } from "./install/slack-oauth";
import { ChannelCheckLive } from "./lifecycle/channel-check";
import { SlackLifecycleLive } from "./lifecycle/slack-lifecycle";
import {
  UninstallSweep,
  UninstallSweepLive,
} from "./lifecycle/uninstall-sweep";
import { WipeJobs, WipeJobsLive } from "./purge/wipe-jobs";
import { SlackChannelsLive } from "./store/slack-channels";
import { SlackInstallsLive } from "./store/slack-installs";
import { SlackPurgeStoreLive } from "./store/slack-purge-store";
import { SlackTargetsStoreLive } from "./store/slack-targets-store";
import { DailyCheck, DailyCheckLive } from "./targets/daily-check";
import { SlackTargetsLive } from "./targets/slack-targets";

const SlackStoresLive = Layer.mergeAll(
  SlackInstallsLive,
  SlackChannelsLive,
  SlackPurgeStoreLive,
  SlackTargetsStoreLive
);

export const SlackLive = Layer.mergeAll(
  SlackDoorLive,
  SlackOAuthLive,
  WipeJobsLive,
  UninstallSweepLive,
  BackfillRunnerLive,
  DailyCheckLive
).pipe(
  Layer.provideMerge(SlackTargetsLive),
  Layer.provideMerge(SlackLifecycleLive),
  Layer.provideMerge(ChannelCheckLive),
  Layer.provideMerge(SlackPeopleLive),
  Layer.provideMerge(SlackStoresLive)
);

export const SlackWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    yield* Effect.forkScoped((yield* WipeJobs).run);
    yield* Effect.forkScoped((yield* UninstallSweep).run);
    yield* Effect.forkScoped((yield* BackfillRunner).run);
    yield* Effect.forkScoped((yield* DailyCheck).run);
  })
);

export const SlackRuntimeLive = SlackWorkersLive.pipe(
  Layer.provideMerge(SlackLive)
);
