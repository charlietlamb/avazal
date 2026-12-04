import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LinkStore } from "../../src/links/store/link-store";
import { IdentityAssertion } from "../../src/schema/identity";
import { OrganizationId } from "../../src/schema/ids";
import { LinkAssertion } from "../../src/schema/link";
import { AppendItem } from "../../src/store/append-request";
import { identityOf } from "../../src/store/prepare-event";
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
  links: [`fixes:${tier}`],
  refs: [`fixes:${tier}`],
});

const ranges = (org: string) =>
  rows<{ origin: string; tier: string; open: boolean }>(
    sql`select origin, tier, until_seq is null as open from ledger.edges where org_id = ${org} order by seq`
  );

const liveAt = (org: string, seq: number) =>
  rows<{ origin: string; tier: string }>(
    sql`select origin, tier from ledger.edges where org_id = ${org} and seq <= ${seq} and (until_seq is null or until_seq > ${seq}) order by origin`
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
        sql`select seq::int as seq from ledger.events where id = ${id}`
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
        const fixes = [{ rel: "fixes", tier: "extracted" }];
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
          { rel: "fixes", tier: "rejected" },
        ]);
        yield* assertLinks(org, [{ rel: "implements", linkerVersion: "2.0" }]);
        expect(yield* openEdges(org)).toEqual([
          { rel: "fixes", tier: "rejected" },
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
        yield* assertLinks(org, [{ from: id, to: TICKET }]);
        expect(yield* ranges(org)).toEqual([
          { origin: "log", tier: "extracted", open: true },
        ]);

        const at = yield* arrive;
        expect(yield* ranges(org)).toEqual([
          { origin: "log", tier: "extracted", open: false },
          { ...ENVELOPE, open: true },
        ]);
        expect(yield* liveAt(org, at)).toEqual([ENVELOPE]);
        expect(yield* liveAt(org, at - 1)).toEqual([
          { origin: "log", tier: "extracted" },
        ]);
        expect(yield* reads(org)).toEqual(shown("asserted"));

        yield* assertLinks(org, [{ from: id, to: TICKET, op: "retract" }]);
        expect(yield* reads(org)).toEqual(shown("asserted"));
        expect(yield* liveAt(org, at)).toEqual([ENVELOPE]);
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
        expect(yield* liveAt(org, at)).toEqual([
          { origin: "log", tier: "confirmed" },
        ]);
        expect(yield* reads(org)).toEqual(shown("confirmed"));

        yield* assertLinks(org, [
          { ...human, tier: "confirmed", op: "retract" },
        ]);
        expect(yield* reads(org)).toEqual(shown("asserted"));
      })
  );

  test.effect(
    "each row in one batch opens and closes its edge at its own seq",
    () =>
      Effect.gen(function* () {
        const org = "org_links_batch_ranges";
        const human = { decidedBy: "per_ana", tier: "confirmed" } as const;
        const written = yield* assertLinks(org, [
          {},
          human,
          { ...human, op: "retract" },
        ]);
        const seqs = written.map((item) =>
          item._tag === "logged" ? item.seq : 0
        );
        expect(
          yield* Effect.forEach(seqs, (seq) =>
            Effect.map(liveAt(org, seq), (live) => live.map(({ tier }) => tier))
          )
        ).toEqual([["extracted"], ["confirmed"], ["extracted"]]);
      })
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
});
