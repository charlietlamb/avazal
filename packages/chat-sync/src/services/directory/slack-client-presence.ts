import { SlackClientPresence } from "@avazal/chat/ports/slack-client-presence";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { Clock, Duration, Effect, Layer, Ref } from "effect";
import { timeChatStage } from "../chat-stage-timing";
import { WriteContext } from "../writes/write-context";

const PRESENCE_TTL = Duration.toMillis(Duration.seconds(30));

interface Seen {
  readonly active: boolean;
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
        return yield* writer.run(
          (session) =>
            session.ownPresence?.() ??
            Effect.succeed({ active: false, connections: 0 })
        );
      }).pipe(
        Effect.orElseSucceed(() => ({ active: false, connections: 0 })),
        timeChatStage("lookup Slack presence")
      );

    const presenceOf = (viewer: Viewer) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const known = (yield* Ref.get(seen)).get(viewer.accountId);
        if (known !== undefined && known.until > now) {
          return known;
        }
        const { active, connections } = yield* lookup(viewer);
        const value = {
          active,
          open: connections > 0,
          until: now + PRESENCE_TTL,
        };
        yield* Ref.update(seen, (all) =>
          new Map(all).set(viewer.accountId, value)
        );
        return value;
      }).pipe(Effect.withSpan("SlackClientPresence.presenceOf"));

    return SlackClientPresence.of({
      isActive: (viewer) =>
        Effect.map(presenceOf(viewer), ({ active }) => active),
      isOpen: (viewer) => Effect.map(presenceOf(viewer), ({ open }) => open),
    });
  })
);
