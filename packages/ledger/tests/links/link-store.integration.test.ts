import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { live, note } from "../support/notes";
import {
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

const cite = (org: string, title: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    const [id] = createdIds(
      yield* append(org, live(SOURCE, [note(1, { title })]))
    );
    return id ?? "";
  });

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
