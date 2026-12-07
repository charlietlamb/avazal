import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { signalSubjects } from "../../src/links/judge/store/signal-subjects";
import { seed } from "../../src/links/model/seed";
import { live, minutesAgo, note } from "../support/notes";
import { append, rows, seedSource, storeLayer } from "../support/test-store";

const SOURCE = "src_signals";
const ROOT = "slack:C1:1.0";
const pull = (n: number) => `github:acme/app/pull/${n}`;
const COMMIT = "github:acme/app/commit/abc";

const post = (
  org: string,
  subject: string,
  options: {
    readonly actor: string;
    readonly minutes: number;
    readonly refs?: ReadonlyArray<{ to: string; rel: string }>;
  }
) =>
  append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        actor: options.actor,
        occurredAt: minutesAgo(options.minutes),
        refs: options.refs ?? [],
      }),
    ])
  );

const keys = (map: ReadonlyMap<string, number> | undefined) =>
  [...(map ?? new Map()).keys()].toSorted();

it.live(storeLayer())("signal subjects", (test) => {
  test.effect(
    "the thread, shipped and usual signals read what the graph already holds",
    () =>
      Effect.gen(function* () {
        const org = "org_signal_subjects";
        yield* seedSource(org, SOURCE);
        yield* post(org, ROOT, {
          actor: "slack:user:T1:U1",
          minutes: 60,
          refs: [{ to: pull(1), rel: "mentions" }],
        });
        yield* post(org, "deploy:1", {
          actor: "github:bot:deployer",
          minutes: 120,
          refs: [{ to: COMMIT, rel: "ships" }],
        });
        yield* post(org, pull(2), {
          actor: "github:user:ines",
          minutes: 600,
          refs: [{ to: COMMIT, rel: "merged_as" }],
        });
        yield* post(org, "slack:C1:5.0", {
          actor: "slack:user:T1:U2",
          minutes: 3000,
          refs: [{ to: pull(3), rel: "discusses" }],
        });
        yield* post(org, "slack:C9:6.0", {
          actor: "slack:user:T1:U3",
          minutes: 3000,
          refs: [{ to: pull(4), rel: "discusses" }],
        });
        const [root] = yield* rows<{ id: string; occurred_at: Date }>(
          sql`select id, occurred_at from ledger.events where org_id = ${org} and subject = ${ROOT}`
        );
        const at = new Date(root?.occurred_at ?? 0).getTime();
        const db = yield* LedgerDatabase;
        const linked = yield* signalSubjects(db, org, seed.signals, {
          ids: [root?.id ?? ""],
          actors: ["slack:user:T1:U1"],
          containers: ["slack:C1"],
          start: at,
          end: at,
        });
        expect(keys(linked.get("thread"))).toEqual([pull(1)]);
        expect(keys(linked.get("shipped"))).toEqual([pull(2)]);
        expect(keys(linked.get("usual"))).toEqual([pull(3)]);
      })
  );

  test.effect(
    "usual breaks equal counts by the most recent link, not by subject name",
    () =>
      Effect.gen(function* () {
        const org = "org_signal_ties";
        yield* seedSource(org, SOURCE);
        yield* post(org, "slack:C1:7.0", {
          actor: "slack:user:T1:U2",
          minutes: 600,
          refs: [{ to: pull(5), rel: "discusses" }],
        });
        yield* post(org, "slack:C1:8.0", {
          actor: "slack:user:T1:U2",
          minutes: 120,
          refs: [{ to: "linear:ENG-7", rel: "discusses" }],
        });
        const db = yield* LedgerDatabase;
        const at = Date.parse(minutesAgo(0));
        const linked = yield* signalSubjects(
          db,
          org,
          seed.signals.map((signal) =>
            signal.kind === "history" ? { ...signal, limit: 1 } : signal
          ),
          {
            ids: [],
            actors: [],
            containers: ["slack:C1"],
            start: at,
            end: at,
          }
        );
        expect(keys(linked.get("usual"))).toEqual(["linear:ENG-7"]);
      })
  );
});
