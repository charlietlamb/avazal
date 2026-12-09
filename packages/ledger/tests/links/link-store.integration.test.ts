import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { migrateLedger } from "../../src/db/ledger-migrated";
import { LinkStore, MAX_LINK_BATCH } from "../../src/links/store/link-store";
import { IdentityAssertion } from "../../src/schema/identity";
import { OrganizationId } from "../../src/schema/ids";
import { LinkAssertion } from "../../src/schema/link";
import { AppendItem } from "../../src/store/append-request";
import { identityOf } from "../../src/store/prepare-event";
import { workEvents, workLinks } from "../../src/store/work-trail-repository";
import { openWork, workId } from "../support/graph";
import { live, type NoteOptions, note } from "../support/notes";
import {
  assertion,
  assertLinks,
  evidenceOf,
  identify,
  linkLayer,
  people,
} from "../support/test-links";
import {
  append,
  createdIds,
  execute,
  rows,
  seedSource,
  setSourceEnabled,
  work,
} from "../support/test-store";

const SOURCE = "src_links";
const PR = "pr:acme/app:1";
const TICKET = "ticket:ENG-1";
const MISSING = `evt_${"m".repeat(26)}`;

const tags = (items: ReadonlyArray<{ _tag: string }>) =>
  items.map((item) => item._tag);

const openEdges = (org: string) =>
  rows<{ rel: string; tier: string }>(
    sql`select rel, tier from ledger.edges where org_id = ${org} and origin = 'log' and until_seq is null order by rel`
  );

const cite = (org: string, title: string, refs: NoteOptions["refs"] = []) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    const [id] = createdIds(
      yield* append(org, live(SOURCE, [note(1, { title, refs })]))
    );
    return id ?? "";
  });

const SUBJECT = "note:1";
const ENVELOPE = { origin: "envelope", tier: "asserted" };
const FIXES = [{ to: TICKET, rel: "fixes" }];

const reads = (org: string) =>
  Effect.map(work(org, SUBJECT), (view) => ({
    links: view.links.map((link) => `${link.rel}:${link.tier}`),
    refs: view.events.flatMap((event) =>
      event.refs.map((ref) => `${ref.rel}:${ref.tier}`)
    ),
  }));

const shown = (tier: string) => ({
  links: [`implements:${tier}`],
  refs: [`implements:${tier}`],
});

const ranges = (org: string) =>
  rows<{ origin: string; tier: string; open: boolean }>(
    sql`select origin, tier, until_seq is null as open from ledger.edges where org_id = ${org} order by seq`
  );

const readsAt = (org: string, asOfSeq: number, subjects = [SUBJECT]) =>
  Effect.flatMap(LedgerDatabase, (db) => {
    const scope = { orgId: org, viewer: null, asOfSeq };
    return Effect.all({
      links: workLinks(db, scope, subjects),
      events: workEvents(db, scope, subjects),
    });
  }).pipe(
    Effect.map(({ links, events }) => ({
      links: links.map((link) => `${link.rel}:${link.tier}`),
      refs: events.rows.flatMap((event) =>
        event.refs.map((ref) => `${ref.rel}:${ref.tier}`)
      ),
    })),
    Effect.orDie
  );

const pending = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* openWork(org, workId("e"), [SUBJECT]);
    const item = note(1, { title: "Fix", refs: FIXES });
    const { id } = identityOf(
      org,
      SOURCE,
      Schema.decodeUnknownSync(AppendItem)(item)
    );
    const arrive = Effect.gen(function* () {
      yield* append(org, live(SOURCE, [item]));
      const [event] = yield* rows<{ seq: number }>(
        sql`select seq::int as seq from ledger.current_versions where event_id = ${id} and until_seq is null`
      );
      return event?.seq ?? 0;
    });
    return { id, arrive };
  });

const repeatTwice = <A, I>(
  schema: Schema.Schema<A, I>,
  input: I,
  write: (
    store: typeof LinkStore.Service,
    batch: readonly A[]
  ) => Effect.Effect<ReadonlyArray<{ _tag: string }>, unknown>
) =>
  Effect.flatMap(Schema.decodeUnknown(schema)(input), (decoded) =>
    Effect.flatMap(LinkStore, (store) => write(store, [decoded, decoded]))
  ).pipe(Effect.map(tags), Effect.orDie);

it.live(linkLayer)("link store", (test) => {
  test.effect(
    "skips a repeat of the latest row and brings a retracted link back when re-asserted",
    () =>
      Effect.gen(function* () {
        const org = "org_links_log";
        const fixes = [{ rel: "implements", tier: "extracted" }];
        expect(tags(yield* assertLinks(org, [{}, {}]))).toEqual([
          "logged",
          "skipped",
        ]);
        expect(yield* openEdges(org)).toEqual(fixes);
        expect(tags(yield* assertLinks(org, [{ op: "retract" }]))).toEqual([
          "logged",
        ]);
        expect(yield* openEdges(org)).toEqual([]);
        expect(tags(yield* assertLinks(org, [{}, {}]))).toEqual([
          "logged",
          "skipped",
        ]);
        expect(yield* openEdges(org)).toEqual(fixes);
        expect(tags(yield* assertLinks(org, [{}]))).toEqual(["skipped"]);
        const ranges = yield* rows<{ open: boolean }>(
          sql`select until_seq is null as open from ledger.edges where org_id = ${org} and origin = 'log' order by seq`
        );
        expect(ranges.map((range) => range.open)).toEqual([false, true]);
      })
  );

  test.effect(
    "a human rejection closes every machine relation on the pair, both ways",
    () =>
      Effect.gen(function* () {
        const org = "org_links_block";
        yield* assertLinks(org, [
          {},
          { rel: "refs" },
          { from: TICKET, to: PR, rel: "mentions" },
        ]);
        expect((yield* openEdges(org)).length).toBe(3);
        yield* assertLinks(org, [
          { tier: "rejected", decidedBy: "per_ana", confidence: 1 },
        ]);
        expect(yield* openEdges(org)).toEqual([
          { rel: "implements", tier: "rejected" },
        ]);
        yield* assertLinks(org, [{ rel: "implements", linkerVersion: "2.0" }]);
        expect(yield* openEdges(org)).toEqual([
          { rel: "implements", tier: "rejected" },
        ]);
      })
  );

  test.effect(
    "refuses a link whose evidence names no event in the org, as a typed outcome",
    () =>
      Effect.gen(function* () {
        const org = "org_links_dangling";
        const theirs = yield* cite("org_links_other", "elsewhere");
        const written = yield* assertLinks(org, [
          { evidence: [{ eventId: MISSING }] },
          { rel: "refs", evidence: [{ eventId: theirs }] },
        ]);
        expect(written).toEqual([
          { _tag: "rejected", reason: "evidence_missing" },
          { _tag: "rejected", reason: "evidence_missing" },
        ]);
        expect(yield* openEdges(org)).toEqual([]);
      })
  );

  test.effect(
    "a repeated instance in one batch is logged once and receipted as skipped",
    () =>
      Effect.gen(function* () {
        const org = OrganizationId.make("org_links_twice");
        expect(
          yield* repeatTwice(LinkAssertion, assertion(), (store, batch) =>
            store.assert(org, batch)
          )
        ).toEqual(["logged", "skipped"]);
        expect(
          yield* repeatTwice(
            IdentityAssertion,
            {
              actor: "slack:user:T1:U2",
              personId: "per_bo",
              op: "assert",
              tier: "verified",
              confidence: 1,
              method: "email",
            },
            (store, batch) => store.identify(org, batch)
          )
        ).toEqual(["logged", "skipped"]);
        const logged = yield* rows<{ count: number }>(
          sql`select (select count(*) from ledger.link_log where org_id = ${org})::int + (select count(*) from ledger.identity_log where org_id = ${org})::int as count`
        );
        expect(logged).toEqual([{ count: 2 }]);
      })
  );

  test.effect(
    "one edge per key: a person outranks the envelope, the envelope outranks the linker, and a rejection hides the pair on every read",
    () =>
      Effect.gen(function* () {
        const org = "org_links_envelope";
        const id = yield* cite(org, "Fix", FIXES);
        yield* openWork(org, workId("e"), [SUBJECT]);
        const human = { from: id, to: TICKET, decidedBy: "per_ana" } as const;

        yield* assertLinks(org, [{ from: id, to: TICKET }]);
        expect(yield* ranges(org)).toEqual([{ ...ENVELOPE, open: true }]);
        expect(yield* reads(org)).toEqual(shown("asserted"));

        yield* assertLinks(org, [{ ...human, tier: "confirmed" }]);
        expect(yield* ranges(org)).toEqual([
          { ...ENVELOPE, open: false },
          { origin: "log", tier: "confirmed", open: true },
        ]);
        expect(yield* reads(org)).toEqual(shown("confirmed"));

        yield* assertLinks(org, [
          { ...human, tier: "confirmed", op: "retract" },
        ]);
        expect((yield* ranges(org)).at(-1)).toEqual({
          ...ENVELOPE,
          open: true,
        });

        yield* assertLinks(org, [
          {
            from: TICKET,
            to: id,
            rel: "mentions",
            tier: "rejected",
            decidedBy: "per_ana",
            confidence: 1,
          },
        ]);
        expect(yield* reads(org)).toEqual({ links: [], refs: [] });
      })
  );

  test.effect(
    "an event that lands after a machine link on its key takes the key at its own seq, and keeps it when the link is retracted",
    () =>
      Effect.gen(function* () {
        const org = "org_links_late_event";
        const { id, arrive } = yield* pending(org);
        const [machine] = yield* assertLinks(org, [{ from: id, to: TICKET }]);
        expect(yield* ranges(org)).toEqual([
          { origin: "log", tier: "extracted", open: true },
        ]);

        const at = yield* arrive;
        expect(yield* ranges(org)).toEqual([
          { origin: "log", tier: "extracted", open: false },
          { ...ENVELOPE, open: true },
        ]);
        const before = machine?._tag === "logged" ? machine.seq : 0;
        expect(yield* readsAt(org, before, [id])).toEqual({
          links: ["implements:extracted"],
          refs: [],
        });
        expect(yield* readsAt(org, at)).toEqual(shown("asserted"));
        expect(yield* reads(org)).toEqual(shown("asserted"));

        yield* assertLinks(org, [{ from: id, to: TICKET, op: "retract" }]);
        expect(yield* reads(org)).toEqual(shown("asserted"));
        expect(yield* readsAt(org, at)).toEqual(shown("asserted"));
      })
  );

  test.effect(
    "an event that lands after a person's decision on its key is kept as superseded, and takes the key when the decision is lifted",
    () =>
      Effect.gen(function* () {
        const org = "org_links_decided_event";
        const { id, arrive } = yield* pending(org);
        const human = { from: id, to: TICKET, decidedBy: "per_ana" } as const;
        yield* assertLinks(org, [{ ...human, tier: "confirmed" }]);

        const at = yield* arrive;
        expect(yield* ranges(org)).toEqual([
          { origin: "log", tier: "confirmed", open: true },
          { ...ENVELOPE, open: false },
        ]);
        expect(yield* readsAt(org, at)).toEqual(shown("confirmed"));
        expect(yield* reads(org)).toEqual(shown("confirmed"));

        yield* assertLinks(org, [
          { ...human, tier: "confirmed", op: "retract" },
        ]);
        expect(yield* reads(org)).toEqual(shown("asserted"));
      })
  );

  test.effect(
    "each row in one batch opens and closes its edge at its own seq, on both read paths",
    () =>
      Effect.gen(function* () {
        const org = "org_links_batch_ranges";
        const id = yield* cite(org, "Fix", FIXES);
        yield* openWork(org, workId("e"), [SUBJECT]);
        const human = {
          from: id,
          to: TICKET,
          decidedBy: "per_ana",
          tier: "confirmed",
        } as const;
        const written = yield* assertLinks(org, [
          { from: id, to: TICKET },
          human,
          { ...human, op: "retract" },
        ]);
        expect(
          yield* Effect.forEach(written, (item) =>
            readsAt(org, item._tag === "logged" ? item.seq : 0)
          )
        ).toEqual([shown("asserted"), shown("confirmed"), shown("asserted")]);
      })
  );

  test.effect(
    "a large batch on one pair projects once per pair and keeps one current edge",
    () =>
      Effect.gen(function* () {
        const org = "org_links_same_pair";
        const batch = (offset: number) =>
          Array.from({ length: 250 }, (_, index) => ({
            confidence: (offset + index + 1) / 1000,
          }));
        yield* assertLinks(org, batch(0));
        const written = yield* assertLinks(org, batch(250));
        expect(new Set(tags(written))).toEqual(new Set(["logged"]));
        expect(yield* openEdges(org)).toEqual([
          { rel: "implements", tier: "extracted" },
        ]);
        const [open] = yield* rows<{ confidence: number }>(
          sql`select confidence from ledger.edges where org_id = ${org} and until_seq is null`
        );
        expect(open?.confidence).toBeCloseTo(0.5);
      })
  );

  test.effect(
    "refuses a batch over the link cap as a typed error, logging nothing",
    () =>
      Effect.gen(function* () {
        const org = OrganizationId.make("org_links_cap");
        const one = yield* Schema.decodeUnknown(LinkAssertion)(assertion());
        const error = yield* Effect.flatMap(LinkStore, (store) =>
          store.assert(
            org,
            Array.from({ length: MAX_LINK_BATCH + 1 }, () => one)
          )
        ).pipe(Effect.flip);
        expect(error).toMatchObject({
          _tag: "BatchTooLarge",
          max: MAX_LINK_BATCH,
        });
        expect(
          yield* rows<{ count: number }>(
            sql`select count(*)::int as count from ledger.link_log where org_id = ${org}`
          )
        ).toEqual([{ count: 0 }]);
      }).pipe(Effect.orDie)
  );

  const hides = [
    {
      name: "its source is disabled",
      hide: (org: string) => setSourceEnabled(org, SOURCE, false),
    },
    {
      name: "its source is tombstoned",
      hide: (org: string) =>
        execute(
          sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${org}, 'source', ${SOURCE}, 1, ${SOURCE}, now())`
        ),
    },
    {
      name: "its key is destroyed",
      hide: (org: string) =>
        Effect.flatMap(Keyring, (keyring) =>
          keyring.destroy(ledgerScope(org, SOURCE))
        ),
    },
  ];

  for (const [index, { name, hide }] of hides.entries()) {
    test.effect(
      `quotes evidence, then reports it unavailable without a quote once ${name}`,
      () =>
        Effect.gen(function* () {
          const org = `org_links_evidence_${index}`;
          const cited = yield* cite(org, "Fix the login bug");
          const evidence = [
            {
              eventId: cited,
              field: "title" as const,
              span: { start: 4, end: 9 },
            },
          ];
          yield* assertLinks(org, [{ evidence }]);
          const link = { from: PR, to: TICKET, rel: "fixes" };
          expect(yield* evidenceOf(org, link)).toEqual([
            { _tag: "quoted", eventId: cited, field: "title", quote: "the l" },
          ]);
          yield* hide(org);
          expect(yield* evidenceOf(org, link)).toEqual([
            { _tag: "unavailable", eventId: cited },
          ]);
        })
    );
  }

  test.effect(
    "people.find is exact only for an applied join or the caller's own me",
    () =>
      Effect.gen(function* () {
        const org = "org_links_people";
        const actor = "slack:user:T1:U1";
        const machine = { actor, op: "assert" as const, method: "email" };
        yield* identify(org, [
          { ...machine, personId: "per_bo", tier: "inferred", confidence: 0.6 },
          { ...machine, personId: "per_cy", tier: "inferred", confidence: 0.4 },
        ]);
        expect(yield* people(org, { actor })).toEqual({
          match: "candidates",
          people: [
            { personId: "per_bo", tier: "inferred", confidence: 0.6 },
            { personId: "per_cy", tier: "inferred", confidence: 0.4 },
          ],
        });
        yield* identify(org, [
          { ...machine, personId: "per_cy", tier: "verified", confidence: 1 },
        ]);
        expect(yield* people(org, { actor })).toEqual({
          match: "exact",
          people: [{ personId: "per_cy", tier: "verified", confidence: 1 }],
        });
        yield* identify(org, [
          {
            ...machine,
            personId: "per_cy",
            tier: "rejected",
            confidence: 1,
            decidedBy: "per_admin",
          },
        ]);
        expect(yield* people(org, { actor })).toEqual({
          match: "candidates",
          people: [{ personId: "per_bo", tier: "inferred", confidence: 0.6 }],
        });
        expect(yield* people(org, { me: true }, "per_ana")).toEqual({
          match: "exact",
          people: [{ personId: "per_ana", tier: "verified", confidence: 1 }],
        });
        expect(yield* people(org, { me: true })).toEqual({
          match: "candidates",
          people: [],
        });
      })
  );

  test.effect(
    "the rollout drops a check's commit link once the check names its pull request, once",
    () =>
      Effect.gen(function* () {
        const org = "org_check_bridges";
        const commit = "github:acme/app/commit/abc1234";
        const pull = { to: "github:acme/app/pull/2", rel: "child_of" };
        const check = (n: number, refs: NoteOptions["refs"]) =>
          note(n, {
            type: "github.check_run.completed",
            subject: `github:acme/app/check_run/${n}`,
            refs,
          });
        yield* seedSource(org, SOURCE);
        yield* append(
          org,
          live(SOURCE, [
            check(1, [{ to: commit, rel: "child_of" }, pull]),
            check(2, [{ to: commit, rel: "child_of" }]),
            note(3, { refs: [{ to: commit, rel: "child_of" }, pull] }),
          ])
        );
        const live_ = () =>
          rows<{ subject: string; to: string }>(
            sql`select e.subject, g.to_ref as to from ledger.edges g
              join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
              where g.org_id = ${org} and g.until_seq is null and g.origin = 'envelope'
              order by e.subject, g.to_ref`
          );
        yield* migrateLedger;
        const after = yield* live_();
        expect(after).toEqual([
          { subject: "github:acme/app/check_run/1", to: pull.to },
          { subject: "github:acme/app/check_run/2", to: commit },
          { subject: "note:3", to: commit },
          { subject: "note:3", to: pull.to },
        ]);
        const watermark = () =>
          rows<{ seq: string }>(
            sql`select seq::text from ledger.watermarks where org_id = ${org}`
          );
        const settled = yield* watermark();
        yield* migrateLedger;
        expect(yield* live_()).toEqual(after);
        expect(yield* watermark()).toEqual(settled);
      })
  );

  test.effect(
    "the migration rollout re-projects rows written under an older class mapping, per org, once, alongside appends",
    () =>
      Effect.gen(function* () {
        const orgs = ["org_reclass_a", "org_reclass_b", "org_reclass_c"];
        const [first = "", second = "", clean = ""] = orgs;
        for (const org of orgs) {
          yield* cite(org, "Two", [
            { to: TICKET, rel: "refs" },
            { to: PR, rel: "fixes" },
          ]);
        }
        yield* execute(
          sql`update ledger.edges set rel_class = 'cluster' where org_id in (${first}, ${second}) and rel = 'refs'`
        );
        const watermarks = () =>
          rows<{ org: string; seq: string }>(
            sql`select org_id as org, seq::text from ledger.watermarks where org_id in (${first}, ${second}, ${clean}) order by org_id`
          );
        const before = yield* watermarks();
        yield* Effect.all(
          [
            migrateLedger,
            append(
              first,
              live(SOURCE, [
                note(2, { title: "Late", refs: [{ to: TICKET, rel: "refs" }] }),
              ])
            ),
          ],
          { concurrency: "unbounded" }
        );
        const history = () =>
          rows<{ org: string; rel: string; relClass: string; open: boolean }>(
            sql`select org_id as org, rel, rel_class as "relClass", until_seq is null as open
              from ledger.edges where org_id in (${first}, ${second}, ${clean}) order by org_id, rel, from_ref, seq`
          );
        const after = yield* history();
        expect(
          after.filter(({ open, relClass, rel }) =>
            open
              ? relClass !== (rel === "refs" ? "context" : "cluster")
              : rel !== "refs"
          )
        ).toEqual([]);
        expect(after.filter(({ open }) => !open).map(({ org }) => org)).toEqual(
          [first, second]
        );
        const ranges = yield* rows<{
          org: string;
          same: boolean;
          raised: boolean;
        }>(
          sql`select g.org_id as org, bool_and(g.until_seq = n.seq) as same, bool_and(w.seq >= n.seq) as raised
            from ledger.edges g
            join ledger.edges n on n.org_id = g.org_id and n.key = g.key and n.until_seq is null
            join ledger.watermarks w on w.org_id = g.org_id
            where g.org_id in (${first}, ${second}, ${clean}) and g.until_seq is not null
            group by g.org_id order by g.org_id`
        );
        expect(ranges).toEqual([
          { org: first, same: true, raised: true },
          { org: second, same: true, raised: true },
        ]);
        const moved = yield* watermarks();
        expect(moved.find(({ org }) => org === clean)).toEqual(
          before.find(({ org }) => org === clean)
        );
        yield* migrateLedger;
        expect(yield* history()).toEqual(after);
        expect(yield* watermarks()).toEqual(moved);
      })
  );
});
