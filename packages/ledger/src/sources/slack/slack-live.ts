import { Effect, Layer } from "effect";
import { SlackPeopleLive } from "./api/slack-people";
import { BackfillRunner, BackfillRunnerLive } from "./backfill/backfill-runner";
import { SlackDoorLive } from "./door/slack-door";
import { SlackOAuthLive } from "./install/slack-oauth";
import {
  MembershipSync,
  MembershipSyncLive,
} from "./lifecycle/membership-sync";
import { SlackLifecycleLive } from "./lifecycle/slack-lifecycle";
import {
  UninstallSweep,
  UninstallSweepLive,
} from "./lifecycle/uninstall-sweep";
import { WipeJobs, WipeJobsLive } from "./purge/wipe-jobs";
import { SlackChannelsLive } from "./store/slack-channels";
import { SlackConnectionsLive } from "./store/slack-connections";
import { SlackInstallsLive } from "./store/slack-installs";
import { SlackPurgeStoreLive } from "./store/slack-purge-store";
import { SlackTargetsStoreLive } from "./store/slack-targets-store";
import { SlackTargetsLive } from "./targets/slack-targets";

const SlackStoresLive = Layer.mergeAll(
  SlackInstallsLive,
  SlackConnectionsLive,
  SlackChannelsLive,
  SlackPurgeStoreLive,
  SlackTargetsStoreLive
);

export const SlackLive = Layer.mergeAll(
  SlackDoorLive,
  SlackOAuthLive,
  WipeJobsLive,
  UninstallSweepLive,
  BackfillRunnerLive
).pipe(
  Layer.provideMerge(MembershipSyncLive),
  Layer.provideMerge(SlackTargetsLive),
  Layer.provideMerge(SlackLifecycleLive),
  Layer.provideMerge(SlackPeopleLive),
  Layer.provideMerge(SlackStoresLive)
);

export const SlackWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    yield* Effect.forkScoped((yield* WipeJobs).run);
    yield* Effect.forkScoped((yield* UninstallSweep).run);
    yield* Effect.forkScoped((yield* BackfillRunner).run);
    yield* Effect.forkScoped((yield* MembershipSync).run);
  })
);

export const SlackRuntimeLive = SlackWorkersLive.pipe(
  Layer.provideMerge(SlackLive)
);
