import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Stream } from "effect";
import { EventStore } from "../../src/store/event-store";
import { openWork, workId } from "../support/graph";
import { live, minutesAgo, note } from "../support/notes";
import {
  append,
  asViewer,
  createdIds,
  search,
  seedSource,
  setSourceEnabled,
  storeLayer,
  timeline,
  work,
} from "../support/test-store";

const ACTOR = "slack:user:p1";

it.live(storeLayer())("event store policy", (test) => {
  test.effect("another org's ids, words and cursors resolve to nothing", () =>
    Effect.gen(function* () {
      yield* seedSource("org_p", "src_p");
      yield* seedSource("org_q", "src_q");
      yield* append(
        "org_p",
        live(
          "src_p",
          [1, 2].map((n) => note(n, { actor: ACTOR, title: `pebble ${n}` }))
        )
      );
      const [theirs] = createdIds(
        yield* append(
          "org_q",
          live("src_q", [note("q", { title: "secret walrus" })])
        )
      );
      yield* openWork("org_q", workId("q"), ["note:q"]);

      expect((yield* search("org_p", { query: "walrus" })).items).toEqual([]);
      for (const ref of [theirs ?? "", workId("q"), "note:q"]) {
        const missing = yield* Effect.flip(work("org_p", ref));
        expect(missing._tag).toBe("WorkNotFound");
      }
      const page = yield* timeline("org_p", { actor: ACTOR, limit: 1 });
      expect(page.nextCursor).not.toBeNull();
      const replayed = yield* Effect.flip(
        timeline("org_q", {
          actor: ACTOR,
          limit: 1,
          cursor: page.nextCursor ?? "",
        })
      );
      expect(replayed._tag).toBe("CursorRejected");
    })
  );

  test.effect(
    "a work item hides members, links and counts behind a hidden intermediate",
    () =>
      Effect.gen(function* () {
        const org = "org_hidden";
        yield* seedSource(org, "src_open");
        yield* seedSource(org, "src_shut");
        const [hidden] = createdIds(
          yield* append(
            org,
            live("src_shut", [note("mid", { subject: "pr:mid" })])
          )
        );
        const shown = createdIds(
          yield* append(
            org,
            live("src_open", [
              note("a", {
                subject: "pr:top",
                occurredAt: minutesAgo(2),
                refs: [{ to: hidden ?? "", rel: "mentions" }],
              }),
              note("b", {
                subject: "pr:top",
                occurredAt: minutesAgo(1),
                refs: [{ to: "pr:mid", rel: "relates" }],
              }),
            ])
          )
        );
        yield* openWork(org, workId("h"), ["pr:top", "pr:mid"]);
        yield* setSourceEnabled(org, "src_shut", false);

        const view = yield* work(org, "pr:top");
        expect(view.members.map((member): string => member.subject)).toEqual([
          "pr:top",
        ]);
        expect(view.events.map((event): string => event.id)).toEqual(shown);
        expect(view.eventCount).toBe(2);
        expect(view.links.map((link): string => link.to)).toEqual(["pr:mid"]);
        expect(
          view.events.flatMap((event) =>
            event.refs.map((ref): string => ref.to)
          )
        ).toEqual(["pr:mid"]);
        expect(yield* Effect.flip(work(org, hidden ?? ""))).toMatchObject({
          _tag: "WorkNotFound",
        });
      })
  );

  test.effect(
    "events sealed under a destroyed ledger scope cannot be opened anywhere",
    () =>
      Effect.gen(function* () {
        const org = "org_destroyed";
        yield* seedSource(org, "src_gone");
        yield* seedSource(org, "src_kept");
        yield* append(
          org,
          live("src_gone", [
            note("gone", { actor: ACTOR, title: "ember gone" }),
          ])
        );
        const kept = createdIds(
          yield* append(
            org,
            live("src_kept", [
              note("kept", { actor: ACTOR, title: "ember kept" }),
            ])
          )
        );
        const keyring = yield* Keyring;
        yield* keyring.destroy(ledgerScope("src_gone"));

        expect(
          (yield* search(org, { query: "ember" })).items.map(
            (event): string => event.id
          )
        ).toEqual(kept);
        const groups = yield* timeline(org, { actor: ACTOR, limit: 10 });
        expect(groups.items.map((group): string => group.latest.id)).toEqual(
          kept
        );
        const store = yield* EventStore;
        const tailed = yield* store
          .tail(0, "detailed")
          .pipe(Stream.take(1), Stream.runCollect, asViewer(org));
        expect(
          Chunk.toReadonlyArray(tailed).map((event): string => event.id)
        ).toEqual(kept);
      })
  );
});
