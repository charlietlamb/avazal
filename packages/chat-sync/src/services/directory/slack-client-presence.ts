import { SlackClientPresence } from "@avazal/chat/ports/slack-client-presence";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { Clock, Duration, Effect, Layer, Ref } from "effect";
import { WriteContext } from "../writes/write-context";

const PRESENCE_TTL = Duration.toMillis(Duration.seconds(30));

interface Seen {
  readonly open: boolean;
  readonly until: number;
}

export const SlackClientPresenceLive = Layer.effect(
  SlackClientPresence,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const seen = yield* Ref.make<ReadonlyMap<string, Seen>>(new Map());

    const lookup = (viewer: Viewer) =>
      Effect.gen(function* () {
        const writer = yield* context.forViewer(viewer);
        const connections = yield* writer.run((session) =>
          session.ownConnections === undefined
            ? Effect.succeed(0)
            : session.ownConnections()
        );
        return connections > 0;
      }).pipe(Effect.orElseSucceed(() => false));

    const isOpen = (viewer: Viewer) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const known = (yield* Ref.get(seen)).get(viewer.accountId);
        if (known !== undefined && known.until > now) {
          return known.open;
        }
        const open = yield* lookup(viewer);
        yield* Ref.update(seen, (all) =>
          new Map(all).set(viewer.accountId, {
            open,
            until: now + PRESENCE_TTL,
          })
        );
        return open;
      }).pipe(Effect.withSpan("SlackClientPresence.isOpen"));

    return SlackClientPresence.of({ isOpen });
  })
);
