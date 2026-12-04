import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Chunk, Effect, Stream } from "effect";
import { EventStore } from "../../src/store/event-store";
import { openWork, workId } from "../support/graph";
import { live, minutesAgo, note } from "../support/notes";
import {
  append,
  asViewer,
  createdIds,
  execute,
  search,
  seedSource,
  setSourceEnabled,
  storeLayer,
  timeline,
  work,
} from "../support/test-store";

const ACTOR = "slack:user:p1";
const SHUT = "src_shut";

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

  const hides = [
    {
      name: "a disabled source",
      org: "org_hidden",
      hide: (org: string) => setSourceEnabled(org, SHUT, false),
    },
    {
      name: "a shredded source, tombstone first",
      org: "org_shredded",
      hide: (org: string) =>
        Effect.gen(function* () {
          yield* execute(
            sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${org}, 'source', ${SHUT}, 1, ${SHUT}, now())`
          );
          const keyring = yield* Keyring;
          yield* keyring.destroy(ledgerScope(org, SHUT));
        }),
    },
  ];

  for (const { name, org, hide } of hides) {
    test.effect(
      `${name} hides members, links, counts, timeline, search and tail, and only in its org`,
      () =>
        Effect.gen(function* () {
          const twin = `${org}_twin`;
          for (const [owner, source] of [
            [org, "src_open"],
            [org, SHUT],
            [twin, SHUT],
          ] as const) {
            yield* seedSource(owner, source);
          }
          const [hidden] = createdIds(
            yield* append(
              org,
              live(SHUT, [
                note("mid", {
                  subject: "pr:mid",
                  actor: ACTOR,
                  title: "ember mid",
                }),
              ])
            )
          );
          const twins = createdIds(
            yield* append(
              twin,
              live(SHUT, [note("twin", { title: "ember twin" })])
            )
          );
          const shown = createdIds(
            yield* append(
              org,
              live("src_open", [
                note("a", {
                  subject: "pr:top",
                  actor: ACTOR,
                  title: "ember a",
                  occurredAt: minutesAgo(2),
                  refs: [{ to: hidden ?? "", rel: "mentions" }],
                }),
                note("b", {
                  subject: "pr:top",
                  actor: ACTOR,
                  title: "ember b",
                  occurredAt: minutesAgo(1),
                  refs: [{ to: "pr:mid", rel: "relates" }],
                }),
              ])
            )
          );
          yield* append(
            org,
            live(SHUT, [note("solo", { subject: "pr:solo", title: "solo" })])
          );
          yield* openWork(org, workId("h"), ["pr:mid", "pr:top"]);
          yield* openWork(org, workId("s"), ["pr:solo"]);
          for (const [id, anchor] of [
            ["h", "pr:mid"],
            ["s", "pr:solo"],
          ] as const) {
            expect(yield* work(org, workId(id))).toMatchObject({
              item: { anchor },
            });
          }
          yield* hide(org);

          expect(yield* Effect.flip(work(org, workId("s")))).toMatchObject({
            _tag: "WorkNotFound",
          });
          const view = yield* work(org, "pr:top");
          expect(view).toMatchObject({ item: { id: workId("h") } });
          expect(view.item.anchor).toBeUndefined();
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
          for (const ref of [hidden ?? "", "pr:mid"]) {
            expect(yield* Effect.flip(work(org, ref))).toMatchObject({
              _tag: "WorkNotFound",
            });
          }
          const groups = yield* timeline(org, { actor: ACTOR, limit: 10 });
          expect(groups.items.map((group): string => group.latest.id)).toEqual([
            shown[1] ?? "",
          ]);
          const [group] = groups.items;
          expect(group).toMatchObject({ work: { id: workId("h") } });
          expect(group?._tag === "work" && group.work.anchor).toBeUndefined();
          expect(
            (yield* search(org, { query: "ember" })).items.map(
              (event): string => event.id
            )
          ).toEqual(shown.toReversed());
          const store = yield* EventStore;
          const tailed = yield* store
            .tail(0, "concise")
            .pipe(Stream.take(2), Stream.runCollect, asViewer(org));
          expect(
            Chunk.toReadonlyArray(tailed).map((event): string => event.id)
          ).toEqual(shown);
          expect(
            (yield* search(twin, { query: "ember" })).items.map(
              (event): string => event.id
            )
          ).toEqual(twins);
        })
    );
  }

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
        yield* openWork(org, workId("k"), ["note:gone", "note:kept"]);
        const keyring = yield* Keyring;
        yield* keyring.destroy(ledgerScope(org, "src_gone"));

        const view = yield* work(org, workId("k"));
        expect(view.events.map((event): string => event.id)).toEqual(kept);
        expect(JSON.stringify(view)).not.toContain("ember gone");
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
