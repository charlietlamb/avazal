import { Layer } from "effect";
import { BackfillRunnerLive } from "./backfill/backfill-runner";
import { SlackDoorLive } from "./door/slack-door";
import { HomePublisherLive } from "./home/home-publisher";
import { SlackInteractionsLive } from "./home/slack-interactions";
import { SlackOAuthLive } from "./install/slack-oauth";
import { ChannelCheckLive } from "./lifecycle/channel-check";
import { SlackLifecycleLive } from "./lifecycle/slack-lifecycle";
import { UninstallSweepLive } from "./lifecycle/uninstall-sweep";
import { WipeJobsLive } from "./purge/wipe-jobs";
import { SlackChannelsLive } from "./store/slack-channels";
import { SlackInstallsLive } from "./store/slack-installs";
import { SlackPurgeStoreLive } from "./store/slack-purge-store";
import { SlackTargetsStoreLive } from "./store/slack-targets-store";
import { DailyCheckLive } from "./targets/daily-check";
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
  Layer.provideMerge(SlackInteractionsLive),
  Layer.provideMerge(SlackTargetsLive),
  Layer.provideMerge(HomePublisherLive),
  Layer.provideMerge(SlackLifecycleLive),
  Layer.provideMerge(ChannelCheckLive),
  Layer.provideMerge(SlackStoresLive)
);
