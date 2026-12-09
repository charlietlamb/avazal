import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { linkerServices, linkUp } from "../support/test-linker";
import {
  append,
  execute,
  rows,
  seedSource,
  withStore,
} from "../support/test-store";

const SOURCE = "src_linker";
const PR = "github:acme/app/pull/7";
const ISSUE = "linear:ENG-42";

const linkerLayer = withStore(Layer.merge(EventStoreLive, linkerServices));

interface EdgeRow {
  readonly from_subject: string;
  readonly rel: string;
  readonly to_ref: string;
}

const edgesOf = (org: string) =>
  rows<EdgeRow>(sql`
    select coalesce(e.subject, g.from_ref) as from_subject, g.rel, g.to_ref
    from ledger.edges g
    left join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and g.tier = 'extracted' and g.until_seq is null
    order by from_subject, g.to_ref`);

const post = (
  org: string,
  subject: string,
  options: {
    text?: string;
    replyTo?: string;
    occurredAt?: string;
    url?: string;
  } = {}
) =>
  append(
    org,
    live(SOURCE, [
      note(subject, {
        subject,
        title: subject,
        ...(options.text ? { text: options.text } : {}),
        ...(options.occurredAt ? { occurredAt: options.occurredAt } : {}),
        ...(options.url ? { url: options.url } : {}),
        refs: options.replyTo
          ? [{ to: options.replyTo, rel: "replies_to" }]
          : [],
      }),
    ])
  );

it.live(linkerLayer)("live linker", (test) => {
  test.effect("a Slack message naming a PR URL links to the PR", () =>
    Effect.gen(function* () {
      const org = "org_linker_url";
      yield* seedSource(org, SOURCE);
      yield* post(org, PR);
      yield* post(org, "slack:C1/1.000", {
        text: "can someone review https://github.com/acme/app/pull/7",
      });
      yield* post(org, "slack:C1/2.000", { text: "lunch?" });
      yield* linkUp(org);
      expect(yield* edgesOf(org)).toEqual([
        { from_subject: "slack:C1/1.000", rel: "mentions", to_ref: PR },
      ]);
      const jobs = yield* rows<{ state: string }>(
        sql`select state from ledger.link_jobs where org_id = ${org}`
      );
      expect(jobs.every(({ state }) => state === "done")).toBe(true);
    })
  );

  test.effect("a thread reply naming a Linear issue links from the reply", () =>
    Effect.gen(function* () {
      const org = "org_linker_reply";
      yield* seedSource(org, SOURCE);
      yield* post(org, ISSUE, { url: "https://linear.app/acme/issue/ENG-42" });
      yield* post(org, "slack:C1/1.000", { text: "checkout is broken" });
      yield* linkUp(org);
      yield* post(org, "slack:C1/2.000", {
        text: "tracking in https://linear.app/acme/issue/ENG-42",
        replyTo: "slack:C1/1.000",
      });
      yield* linkUp(org);
      expect(yield* edgesOf(org)).toEqual([
        { from_subject: "slack:C1/2.000", rel: "mentions", to_ref: ISSUE },
      ]);
    })
  );

  test.effect(
    "a key cited before its ticket arrives links once the ticket arrives",
    () =>
      Effect.gen(function* () {
        const org = "org_linker_late";
        yield* seedSource(org, SOURCE);
        const at = (minutes: number) =>
          new Date(
            Date.parse("2026-12-01T10:00:00Z") + minutes * 60_000
          ).toISOString();
        yield* post(org, "slack:C1/1.000", {
          text: "eng-42 is still failing",
          occurredAt: at(10),
        });
        yield* post(org, "slack:C1/2.000", {
          text: "eng 42 people in the channel",
          occurredAt: at(10),
        });
        yield* post(org, "slack:C1/3.000", {
          text: "filed as ENG-42",
          occurredAt: at(0),
        });
        yield* linkUp(org);
        expect(yield* edgesOf(org)).toEqual([]);
        yield* post(org, ISSUE, { occurredAt: at(5) });
        yield* linkUp(org);
        expect(yield* edgesOf(org)).toEqual([
          { from_subject: "slack:C1/1.000", rel: "mentions", to_ref: ISSUE },
        ]);
      })
  );

  test.effect(
    "a fresh linker of a new version re-links what an older one marked, once",
    () =>
      Effect.gen(function* () {
        const org = "org_linker_version";
        yield* seedSource(org, SOURCE);
        yield* post(org, ISSUE);
        yield* post(org, "slack:C1/1.000", { text: "ENG-42 is still failing" });
        yield* linkUp(org);
        yield* execute(sql`delete from ledger.edges where org_id = ${org}`);
        yield* execute(sql`delete from ledger.link_log where org_id = ${org}`);
        yield* linkUp(org);
        expect(yield* edgesOf(org)).toEqual([]);
        yield* execute(
          sql`update ledger.link_marks set linker_version = '0.9.0' where org_id = ${org}`
        );
        yield* linkUp(org).pipe(Effect.provide(linkerServices));
        const linked = [
          { from_subject: "slack:C1/1.000", rel: "mentions", to_ref: ISSUE },
        ];
        expect(yield* edgesOf(org)).toEqual(linked);
        const logged = () =>
          rows<{ n: string }>(
            sql`select count(*)::text as n from ledger.link_log where org_id = ${org}`
          );
        const before = yield* logged();
        yield* linkUp(org);
        expect(yield* logged()).toEqual(before);
        expect(yield* edgesOf(org)).toEqual(linked);
      })
  );

  test.effect("linking again writes nothing new", () =>
    Effect.gen(function* () {
      const org = "org_linker_again";
      yield* seedSource(org, SOURCE);
      yield* post(org, PR);
      yield* post(org, "slack:C1/1.000", { text: "acme/app#7 is merged" });
      yield* linkUp(org);
      const before = yield* rows<{ total: number }>(
        sql`select count(*)::int as total from ledger.link_log where org_id = ${org}`
      );
      yield* execute(
        sql`update ledger.link_jobs set state = 'pending' where org_id = ${org}`
      );
      yield* linkUp(org);
      expect(
        yield* rows<{ total: number }>(
          sql`select count(*)::int as total from ledger.link_log where org_id = ${org}`
        )
      ).toEqual(before);
      expect((yield* edgesOf(org)).map(({ to_ref }) => to_ref)).toEqual([PR]);
    })
  );
});
