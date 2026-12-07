import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { openWork, workId } from "../support/graph";
import { live, minutesAgo, note, replay } from "../support/notes";
import {
  append,
  createdIds,
  execute,
  rows,
  search,
  seedSource,
  setSourceEnabled,
  storeLayer,
  timeline,
  work,
} from "../support/test-store";

const ORG = "org_append";
const SOURCE = "src_append";

const tags = (items: ReadonlyArray<{ _tag: string }>) =>
  items.map((item) => item._tag);

it.live(storeLayer())("event store append", (test) => {
  test.effect("appends once and answers a resend as a duplicate", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      const batch = live(SOURCE, [note(1), note(2)]);
      const first = yield* append(ORG, batch);
      const again = yield* append(ORG, batch);
      expect(tags(first)).toEqual(["created", "created"]);
      expect(tags(again)).toEqual(["duplicate", "duplicate"]);
      const events = (items: typeof first) =>
        items.map((item) => ("event" in item ? item.event : undefined));
      expect(events(again)).toEqual(events(first));
    })
  );

  test.effect("a live write that changes a stored logical id conflicts", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      const logicalId = `${SOURCE}:k1`;
      yield* append(ORG, live(SOURCE, [note("k", { logicalId })]));
      const changed = yield* append(
        ORG,
        live(SOURCE, [
          note("k", { logicalId, title: "changed" }),
          note("m", { logicalId: `${SOURCE}:k2` }),
          note("m", { logicalId: `${SOURCE}:k2`, title: "other" }),
        ])
      );
      expect(changed).toEqual([
        { _tag: "rejected", reason: "conflict" },
        expect.objectContaining({ _tag: "created" }),
        { _tag: "rejected", reason: "conflict" },
      ]);
    })
  );

  test.effect(
    "a replay swaps the current version and closes its envelope edges",
    () =>
      Effect.gen(function* () {
        yield* seedSource(ORG, SOURCE);
        const logicalId = `${SOURCE}:r1`;
        const refs = [{ to: "ticket:1", rel: "fixes" }];
        const [old] = yield* append(
          ORG,
          live(SOURCE, [note("r", { logicalId, refs })])
        );
        const [next] = yield* append(
          ORG,
          replay(SOURCE, [
            note("r", {
              logicalId,
              refs,
              title: "fixed mapping",
              expects: old && "event" in old ? old.event.id : null,
            }),
          ])
        );
        expect(old?._tag).toBe("created");
        expect(next?._tag).toBe("created");
        const versions = yield* rows<{ event_id: string; open: boolean }>(
          sql`select event_id, until_seq is null as open from ledger.current_versions where org_id = ${ORG} and logical_id = ${logicalId} order by seq`
        );
        const ids = [old, next].map((item) =>
          item && "event" in item ? item.event.id : ""
        );
        expect(versions).toEqual([
          { event_id: ids[0] ?? "", open: false },
          { event_id: ids[1] ?? "", open: true },
        ]);
        const edges = yield* rows<{ event_id: string; open: boolean }>(
          sql`select event_id, until_seq is null as open from ledger.edges where org_id = ${ORG} and to_ref = 'ticket:1' order by seq`
        );
        expect(edges).toEqual(versions);
      })
  );

  test.effect("stored refs carry the writer's tier and basis", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      const [item] = yield* append(
        ORG,
        live(SOURCE, [
          note("t", { refs: [{ to: "pr:acme/app:7", rel: "fixes" }] }),
        ])
      );
      expect(item && "event" in item ? item.event.refs : []).toEqual([
        expect.objectContaining({
          to: "pr:acme/app:7",
          rel: "implements",
          tier: "asserted",
          basis: "writer",
        }),
      ]);
    })
  );

  test.effect(
    "stores a forward alias under its canonical relation and an inverse alias in the canonical direction",
    () =>
      Effect.gen(function* () {
        const org = "org_append_alias";
        yield* seedSource(org, SOURCE);
        const [id] = createdIds(
          yield* append(
            org,
            live(SOURCE, [
              note("a", {
                title: "alias walrus",
                actor: "github:user:alias",
                refs: [
                  { to: "ticket:5", rel: "fixes" },
                  { to: "ticket:6", rel: "implemented_by" },
                ],
              }),
            ])
          )
        );
        const canonical = [
          `${id} implements ticket:5`,
          "ticket:6 implements note:a",
        ];
        expect(
          (yield* rows<{ link: string }>(
            sql`select from_ref || ' ' || rel || ' ' || to_ref as link from ledger.edges where org_id = ${org}`
          )).map(({ link }) => link)
        ).toEqual(expect.arrayContaining(canonical));
        const shown = (
          links: ReadonlyArray<{ from: string; rel: string; to: string }>
        ) =>
          links.map((link) => `${link.from} ${link.rel} ${link.to}`).toSorted();
        const [found] = (yield* search(org, { query: "walrus" })).items;
        const [group] = (yield* timeline(org, {
          actor: "github:user:alias",
          limit: 10,
        })).items;
        yield* openWork(org, workId("a"), ["note:a"]);
        const view = yield* work(org, "note:a");
        expect([
          shown(found?.refs ?? []),
          shown(group?.latest.refs ?? []),
          shown(view.events.flatMap((event) => event.refs)),
          shown(view.links),
        ]).toEqual(new Array(4).fill(canonical.toSorted()));
      })
  );

  test.effect(
    "reads event-to-event refs back in both orientations and hides a hidden far end in either",
    () =>
      Effect.gen(function* () {
        const org = "org_append_alias_events";
        const hiddenSource = "src_append_hidden";
        yield* seedSource(org, SOURCE);
        yield* seedSource(org, hiddenSource);
        const [forward = "", backward = ""] = createdIds(
          yield* append(org, live(SOURCE, [note("f"), note("b")]))
        );
        const [hiddenForward = "", hiddenBackward = ""] = createdIds(
          yield* append(org, live(hiddenSource, [note("hf"), note("hb")]))
        );
        const [id = ""] = createdIds(
          yield* append(
            org,
            live(SOURCE, [
              note("e", {
                title: "event narwhal",
                actor: "github:user:event-alias",
                refs: [
                  { to: forward, rel: "fixes" },
                  { to: backward, rel: "implemented_by" },
                  { to: hiddenForward, rel: "fixes" },
                  { to: hiddenBackward, rel: "implemented_by" },
                ],
              }),
            ])
          )
        );
        yield* setSourceEnabled(org, hiddenSource, false);
        const shown = (
          links: ReadonlyArray<{ from: string; rel: string; to: string }>
        ) =>
          links.map((link) => `${link.from} ${link.rel} ${link.to}`).toSorted();
        const [found] = (yield* search(org, { query: "narwhal" })).items;
        const [group] = (yield* timeline(org, {
          actor: "github:user:event-alias",
          limit: 10,
        })).items;
        yield* openWork(org, workId("e"), ["note:e"]);
        const view = yield* work(org, "note:e");
        expect([
          shown(found?.refs ?? []),
          shown(group?.latest.refs ?? []),
          shown(view.events.flatMap((event) => event.refs)),
          shown(view.links),
        ]).toEqual(
          new Array(4).fill(
            [
              `${id} implements ${forward}`,
              `${backward} implements note:e`,
            ].toSorted()
          )
        );
      })
  );

  test.effect(
    "drops refs to another org's events, keeps its own and its unseen ones, and returns neither unresolved kind",
    () =>
      Effect.gen(function* () {
        const unseen = `evt_${"u".repeat(26)}`;
        yield* seedSource(ORG, SOURCE);
        yield* seedSource("org_other", SOURCE);
        const [theirs] = createdIds(
          yield* append("org_other", live(SOURCE, [note("theirs")]))
        );
        const [ours] = createdIds(
          yield* append(ORG, live(SOURCE, [note("ours")]))
        );
        const [item] = yield* append(
          ORG,
          live(SOURCE, [
            note("x", {
              refs: [
                { to: theirs ?? "", rel: "mentions" },
                { to: ours ?? "", rel: "mentions" },
                { to: unseen, rel: "mentions" },
                { to: "ticket:9", rel: "fixes" },
              ],
            }),
          ])
        );
        const sent = item && "event" in item ? item.event : undefined;
        expect(sent?.refs.map((ref): string => ref.to)).toEqual([
          ours ?? "",
          "ticket:9",
        ]);
        const stored = yield* rows<{ to_ref: string }>(
          sql`select to_ref from ledger.edges where org_id = ${ORG} and from_ref = ${sent?.id ?? ""} order by to_ref`
        );
        expect(stored.map((edge) => edge.to_ref)).toEqual(
          [ours ?? "", unseen, "ticket:9"].toSorted()
        );
      })
  );

  const unreadable = [
    {
      name: "a disabled source",
      org: "org_append_disabled",
      hide: (org: string) => setSourceEnabled(org, "src_target", false),
    },
    {
      name: "a tombstoned source",
      org: "org_append_tombstoned",
      hide: (org: string) =>
        execute(
          sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${org}, 'source', 'src_target', 1, 'src_target', now())`
        ),
    },
    {
      name: "a superseded version",
      org: "org_append_superseded",
      hide: (org: string, expects: string | null) =>
        append(
          org,
          replay("src_target", [
            note("target", {
              logicalId: "src_target:t",
              title: "next version",
              expects,
            }),
          ])
        ),
    },
  ];

  for (const { name, org, hide } of unreadable) {
    test.effect(
      `keeps a same-org ref to ${name} out of the response but stores its edge`,
      () =>
        Effect.gen(function* () {
          yield* seedSource(org, SOURCE);
          yield* seedSource(org, "src_target");
          const [target] = createdIds(
            yield* append(
              org,
              live("src_target", [
                note("target", { logicalId: "src_target:t" }),
              ])
            )
          );
          yield* hide(org, target ?? null);
          const [item] = yield* append(
            org,
            live(SOURCE, [
              note("w", {
                refs: [
                  { to: target ?? "", rel: "mentions" },
                  { to: "ticket:4", rel: "fixes" },
                ],
              }),
            ])
          );
          const sent = item && "event" in item ? item.event : undefined;
          expect(sent?.refs.map((ref): string => ref.to)).toEqual(["ticket:4"]);
          const stored = yield* rows<{ to_ref: string }>(
            sql`select to_ref from ledger.edges where org_id = ${org} and from_ref = ${sent?.id ?? ""} order by to_ref`
          );
          expect(stored.map((edge) => edge.to_ref)).toEqual(
            [target ?? "", "ticket:4"].toSorted()
          );
        })
    );
  }

  test.effect("refuses future, disabled-source and erased writes", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, "src_off");
      yield* seedSource(ORG, "src_erased");
      const future = new Date(Date.now() + 2 * 86_400_000).toISOString();
      expect(
        yield* append(
          ORG,
          live(SOURCE, [
            note("f", { occurredAt: future }),
            note("p", { occurredAt: minutesAgo(1) }),
          ])
        )
      ).toEqual([
        { _tag: "rejected", reason: "future" },
        expect.objectContaining({ _tag: "created" }),
      ]);
      yield* setSourceEnabled(ORG, "src_off", false);
      expect(yield* append(ORG, live("src_off", [note("o")]))).toEqual([
        { _tag: "rejected", reason: "source_disabled" },
      ]);
      yield* execute(
        sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${ORG}, 'message', 'C1:1.0', 1, 'src_erased', now())`
      );
      expect(
        yield* append(
          ORG,
          live("src_erased", [
            note("e", { logicalId: "src_erased:C1:1.0:edit:2.0" }),
          ])
        )
      ).toEqual([{ _tag: "rejected", reason: "erased" }]);
    })
  );
});
