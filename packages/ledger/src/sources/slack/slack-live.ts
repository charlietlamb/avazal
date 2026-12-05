import { Effect, Layer } from "effect";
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

const SlackStoresLive = Layer.mergeAll(
  SlackInstallsLive,
  SlackChannelsLive,
  SlackPurgeStoreLive
);

export const SlackLive = Layer.mergeAll(
  SlackDoorLive,
  SlackOAuthLive,
  WipeJobsLive,
  UninstallSweepLive
).pipe(
  Layer.provideMerge(SlackLifecycleLive),
  Layer.provideMerge(ChannelCheckLive),
  Layer.provideMerge(SlackStoresLive)
);

export const SlackWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    yield* Effect.forkScoped((yield* WipeJobs).run);
    yield* Effect.forkScoped((yield* UninstallSweep).run);
  })
);

export const SlackRuntimeLive = SlackWorkersLive.pipe(
  Layer.provideMerge(SlackLive)
);
