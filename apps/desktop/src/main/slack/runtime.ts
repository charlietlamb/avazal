import { Effect, Layer, ManagedRuntime, Option } from "effect";
import type { SlackApi } from "./api";
import { SlackImportLive } from "./import";
import { importApiLayer } from "./import-api";
import { SlackPacerLive } from "./pacer";
import { channelSectionsTask } from "./slack-channel-sections";
import { followedThreadsTask } from "./slack-followed-threads";
import { slackSnapshotSyncLayer } from "./snapshot-sync";
import type { SlackView } from "./view";
import { SlackTransport, SlackWebLive } from "./web-api";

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

export const makeSlackRuntime = (view: SlackView, api: SlackApi) => {
  const web = SlackWebLive.pipe(
    Layer.provide(transportLayer(view)),
    Layer.provide(SlackPacerLive)
  );
  return ManagedRuntime.make(
    Layer.merge(
      SlackImportLive,
      slackSnapshotSyncLayer([followedThreadsTask, channelSectionsTask])
    ).pipe(Layer.provideMerge(web), Layer.provide(importApiLayer(api)))
  );
};
