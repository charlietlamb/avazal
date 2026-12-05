import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { LinkStore } from "../../src/links/store/link-store";
import { IdentityQuery } from "../../src/schema/people-list";
import { identify, linkLayer } from "../support/test-links";
import { asViewer } from "../support/test-store";

const machine = { op: "assert" as const, method: "email" };
const BO = "slack:user:T1:UBO";
const CY = "slack:user:T1:UCY";
const DI = "slack:user:T1:UDI";

const identitiesOf = (
  org: string,
  query: Schema.Schema.Encoded<typeof IdentityQuery> = {}
) =>
  Effect.flatMap(
    Effect.orDie(Schema.decodeUnknown(IdentityQuery)(query)),
    (q) => Effect.flatMap(LinkStore, (store) => store.identities(q))
  ).pipe(asViewer(org), Effect.orDie);

const seed = (org: string) =>
  identify(org, [
    {
      ...machine,
      actor: BO,
      personId: "per_bo",
      tier: "inferred",
      confidence: 0.6,
    },
    {
      ...machine,
      actor: CY,
      personId: "per_bo",
      tier: "verified",
      confidence: 1,
    },
    {
      ...machine,
      actor: CY,
      personId: "per_cy",
      tier: "inferred",
      confidence: 0.4,
    },
    {
      ...machine,
      actor: DI,
      personId: "per_cy",
      tier: "inferred",
      confidence: 0.7,
    },
    {
      ...machine,
      actor: DI,
      personId: "per_di",
      tier: "rejected",
      confidence: 1,
      decidedBy: "per_admin",
    },
  ]);

const pairs = (items: ReadonlyArray<{ actor: string; personId: string }>) =>
  items.map((item) => `${item.personId}:${item.actor}`);

it.live(linkLayer)("identities", (test) => {
  test.effect(
    "lists current joins ordered by person, applied first, without rejected rows",
    () =>
      Effect.gen(function* () {
        const org = "org_identities_all";
        yield* seed(org);
        const items = yield* identitiesOf(org);
        expect(pairs(items)).toEqual([
          `per_bo:${CY}`,
          `per_bo:${BO}`,
          `per_cy:${DI}`,
          `per_cy:${CY}`,
        ]);
        expect(items.map((item) => item.applied)).toEqual([
          true,
          false,
          false,
          false,
        ]);
      })
  );

  test.effect("filters to one person", () =>
    Effect.gen(function* () {
      const org = "org_identities_person";
      yield* seed(org);
      expect(pairs(yield* identitiesOf(org, { person: "per_cy" }))).toEqual([
        `per_cy:${DI}`,
        `per_cy:${CY}`,
      ]);
    })
  );

  test.effect("suggested keeps only inferred joins that are not applied", () =>
    Effect.gen(function* () {
      const org = "org_identities_suggested";
      yield* seed(org);
      const items = yield* identitiesOf(org, { suggested: true });
      expect(pairs(items)).toEqual([
        `per_bo:${BO}`,
        `per_cy:${DI}`,
        `per_cy:${CY}`,
      ]);
      expect(items.every((item) => item.tier === "inferred")).toBe(true);
    })
  );

  test.effect("never shows another organization's joins", () =>
    Effect.gen(function* () {
      yield* seed("org_identities_owner");
      expect(yield* identitiesOf("org_identities_stranger")).toEqual([]);
    })
  );
});
