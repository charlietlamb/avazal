import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiWithoutWorker } from "./api-client";
import { fixture } from "./github-merge-facts-fixture";

it.live(apiWithoutWorker(), 60_000)(
  "GitHub merge fact installation grants",
  (it) => {
    it.effect(
      "does not reuse a delivery received before an installation rebind",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const f = yield* fixture(701_004);
            const before = yield* f.send(77);
            const delivery = yield* f.inbox(before);
            expect(delivery).toBeDefined();
            if (!delivery) {
              return yield* Effect.dieMessage("Missing webhook delivery");
            }
            yield* f.updateGrant({
              boundAt: new Date(delivery.receivedAt.getTime() + 1),
            });
            yield* f.worker.process(before);
            expect(yield* f.read).toEqual([]);
            expect(f.reads).toEqual([]);
            expect((yield* f.inbox(before))?.reconciledAt).toBeInstanceOf(Date);

            const after = yield* f.send(77);
            yield* f.worker.process(after);
            expect(
              (yield* f.read).map(({ pullRequestId }) => pullRequestId)
            ).toEqual(["770"]);
          })
        )
    );

    it.effect(
      "drops verified evidence if repository access was revoked during the provider read",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const mode: { beforePull?: () => Promise<void> } = {};
            const f = yield* fixture(701_005, mode);
            mode.beforePull = () =>
              Effect.runPromise(f.updateGrant({ repositoryIds: ["78"] }));
            const delivery = yield* f.send(77);
            yield* f.worker.process(delivery);
            expect(f.reads).toContain("/repos/fixture/repo-77/pulls/7");
            expect(yield* f.read).toEqual([]);
            expect((yield* f.inbox(delivery))?.reconciledAt).toBeInstanceOf(
              Date
            );
          })
        )
    );
  }
);
