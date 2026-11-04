import { Effect, Layer, ManagedRuntime, Option } from "effect";
import { SlackImportLive } from "./import";
import type { ImportApi } from "./import-api";
import { SlackPacerLive } from "./pacer";
import { channelSectionsTask } from "./slack-channel-sections";
import { followedThreadsTask } from "./slack-followed-threads";
import { SlackLiveLayer } from "./slack-live";
import { SlackSendLive } from "./slack-send";
import { slackSocketLayer } from "./slack-socket";
import { SlackTransport } from "./slack-transport";
import { slackSnapshotSyncLayer } from "./snapshot-sync";
import type { SlackView } from "./view";
import { SlackWebLive } from "./web-api";

const lookup = (run: () => Promise<string | null>) =>
  Effect.tryPromise(run).pipe(
    Effect.map(Option.fromNullable),
    Effect.orElseSucceed(() => Option.none<string>())
  );

const transportLayer = (view: SlackView) =>
  Layer.succeed(
    SlackTransport,
    SlackTransport.of({
      post: (method, body) => Effect.promise(() => view.post(method, body)),
      token: (teamId) => lookup(() => view.token(teamId)),
      refresh: (teamId) => lookup(() => view.refresh(teamId)),
    })
  );

export const makeSlackRuntime = (
  view: SlackView,
  api: Layer.Layer<ImportApi>
) => {
  const web = SlackWebLive.pipe(
    Layer.provide(transportLayer(view)),
    Layer.provide(SlackPacerLive)
  );
  return ManagedRuntime.make(
    Layer.mergeAll(
      SlackImportLive,
      SlackSendLive,
      slackSnapshotSyncLayer([followedThreadsTask, channelSectionsTask]),
      SlackLiveLayer.pipe(
        Layer.provide(slackSocketLayer((url) => view.socketHeaders(url)))
      )
    ).pipe(Layer.provideMerge(web), Layer.provideMerge(api))
  );
};
