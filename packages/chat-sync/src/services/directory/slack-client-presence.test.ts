import { expect } from "bun:test";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { SlackClientPresence } from "@avazal/chat/ports/slack-client-presence";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { toAccountId, toExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Ref, TestClock } from "effect";
import {
  WriteContext,
  WriteNotFound,
  type Writer,
} from "../writes/write-context";
import { SlackClientPresenceLive } from "./slack-client-presence";

const viewer = (id: string) =>
  ({
    accountId: toAccountId(`chac_${id}`),
    memberId: toExternalId("U1"),
  }) as Viewer;

it.effect(
  "Slack connection count does not imply activity, and cached activity expires",
  () =>
    Effect.gen(function* () {
      const status = yield* Ref.make({ active: false, connections: 2 });
      const calls = yield* Ref.make(0);
      const read = Effect.zipRight(
        Ref.update(calls, (count) => count + 1),
        Ref.get(status)
      );
      const missing = viewer("missing");
      const chat = { ownPresence: () => read } as unknown as ChatSession;
      const run: Writer["run"] = (use) => Effect.orDie(use(chat));
      const layer = Layer.succeed(WriteContext, {
        forViewer: ({ accountId }) =>
          accountId === missing.accountId
            ? Effect.fail(new WriteNotFound())
            : Effect.succeed({ run } as Writer),
        inConversation: () => Effect.fail(new WriteNotFound()),
        inWorkspace: () => Effect.fail(new WriteNotFound()),
      });
      const check = (presence: SlackClientPresence["Type"]) =>
        Effect.gen(function* () {
          const account = viewer("first");
          expect(yield* presence.isOpen(account)).toBe(true);
          expect(yield* presence.isActive(account)).toBe(false);
          expect(yield* Ref.get(calls)).toBe(1);

          yield* Ref.set(status, { active: true, connections: 1 });
          expect(yield* presence.isActive(account)).toBe(false);
          expect(yield* presence.isActive(viewer("second"))).toBe(true);
          expect(yield* presence.isActive(missing)).toBe(false);

          yield* TestClock.adjust("31 seconds");
          expect(yield* presence.isActive(account)).toBe(true);
          yield* Ref.set(status, { active: false, connections: 0 });
          yield* TestClock.adjust("31 seconds");
          expect(yield* presence.isActive(account)).toBe(false);
          expect(yield* presence.isOpen(account)).toBe(false);
          expect(yield* Ref.get(calls)).toBe(4);
        });
      yield* Effect.flatMap(SlackClientPresence, check).pipe(
        Effect.provide(SlackClientPresenceLive.pipe(Layer.provide(layer)))
      );
    })
);
