import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { EventStore } from "../../src/store/event-store";
import { asViewer, storeLayer } from "../support/test-store";
import { write } from "../work/work-support";

const JIM = "slack:user:T1:UJIM";
const DAN = "slack:user:T1:UDAN";

const actors = (org: string) =>
  Effect.flatMap(EventStore, (store) => store.actors()).pipe(asViewer(org));

it.live(storeLayer())("event store actors", (test) => {
  test.effect(
    "names each actor from its recent events and keeps its latest sighting and event",
    () =>
      Effect.gen(function* () {
        const org = "org_actors_seen";
        yield* write(
          org,
          "note:1",
          "note.added",
          { actorName: "Jim Bob", actorImage: "https://img.test/jim.png" },
          undefined,
          { actor: JIM, at: "2026-12-01T10:00:00.000Z" }
        );
        yield* write(org, "note:2", "note.added", {}, undefined, {
          actor: JIM,
          at: "2026-12-02T10:00:00.000Z",
        });
        yield* write(org, "note:3", "note.added", {}, undefined, {
          actor: DAN,
          at: "2026-12-03T10:00:00.000Z",
        });

        const seen = yield* actors(org);
        expect(seen).toHaveLength(2);
        expect(seen.find((row) => row.actor === JIM)).toEqual({
          actor: JIM,
          name: "Jim Bob",
          image: "https://img.test/jim.png",
          lastSeenAt: new Date("2026-12-02T10:00:00.000Z"),
          latest: expect.objectContaining({
            type: "note.added",
            occurredAt: new Date("2026-12-02T10:00:00.000Z"),
          }),
        });
        expect(seen.find((row) => row.actor === DAN)).toEqual({
          actor: DAN,
          lastSeenAt: new Date("2026-12-03T10:00:00.000Z"),
          latest: expect.objectContaining({
            occurredAt: new Date("2026-12-03T10:00:00.000Z"),
          }),
        });
        expect(yield* actors("org_actors_seen_other")).toEqual([]);
      })
  );
});
