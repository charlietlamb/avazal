import { Layer } from "effect";
import { SlackDoorLive } from "./door/slack-door";
import { SlackOAuthLive } from "./install/slack-oauth";
import { ChannelCheckLive } from "./lifecycle/channel-check";
import { SlackLifecycleLive } from "./lifecycle/slack-lifecycle";
import { UninstallSweepLive } from "./lifecycle/uninstall-sweep";
import { WipeJobsLive } from "./purge/wipe-jobs";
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
