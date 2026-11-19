import type { SlackEphemeralEvent } from "@avazal/schema/desktop/slack/slack-command-requests";
import { Effect, Layer, ManagedRuntime, Option } from "effect";
import { SlackBridgeLive } from "./bridge/slack-bridge";
import { SlackImportLive } from "./import/import";
import type { ImportApi } from "./import/import-api";
import { slackSnapshotSyncLayer } from "./import/sync/snapshot-sync";
import { slackEphemeralsLayer } from "./live/slack-ephemerals";
import { SlackLiveLayer } from "./live/slack-live";
import { slackSocketLayer } from "./live/slack-socket";
import { SlackPacerLive } from "./transport/pacer";
import { FAILED_RESPONSE } from "./transport/slack-http";
import { SlackTransport } from "./transport/slack-transport";
import { SlackWebLive } from "./transport/web-api";
import type { SlackView } from "./view";
import { channelSectionsTask } from "./views/slack-channel-sections";
import { slackDraftsTask } from "./views/slack-drafts";
import { followedThreadsTask } from "./views/slack-followed-threads";
import { slackSavedTask } from "./views/slack-saved";

const lookup = (run: () => Promise<string | null>) =>
  Effect.tryPromise(run).pipe(
    Effect.map(Option.fromNullable),
    Effect.orElseSucceed(() => Option.none<string>())
  );

const transportLayer = (view: SlackView) =>
  Layer.succeed(
    SlackTransport,
    SlackTransport.of({
      post: (method, body) =>
        Effect.tryPromise(() => view.post(method, body)).pipe(
          Effect.tapError((error) =>
            Effect.logError("slack api request threw", error)
          ),
          Effect.orElseSucceed(() => FAILED_RESPONSE)
        ),
      token: (teamId) => lookup(() => view.token(teamId)),
      refresh: (teamId) => lookup(() => view.refresh(teamId)),
    })
  );

export const makeSlackRuntime = (
  view: SlackView,
  api: Layer.Layer<ImportApi>,
  publishEphemeral: (event: SlackEphemeralEvent) => void
) => {
  const web = SlackWebLive.pipe(
    Layer.provide(transportLayer(view)),
    Layer.provide(SlackPacerLive)
  );
  const snapshots = slackSnapshotSyncLayer([
    followedThreadsTask,
    channelSectionsTask,
    slackSavedTask,
    slackDraftsTask,
  ]);
  return ManagedRuntime.make(
    Layer.mergeAll(
      snapshots,
      SlackBridgeLive.pipe(Layer.provide(snapshots)),
      SlackLiveLayer.pipe(
        Layer.provide(slackSocketLayer((url) => view.socketHeaders(url))),
        Layer.provide(snapshots),
        Layer.provide(slackEphemeralsLayer(publishEphemeral))
      )
    ).pipe(
      Layer.provideMerge(SlackImportLive),
      Layer.provideMerge(web),
      Layer.provideMerge(api)
    )
  );
};
