import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { fits } from "../../src/api/budget";
import { MAX_QUOTE } from "../../src/schema/link";
import {
  entitiesApi,
  notFound,
  opened,
  SECONDARY,
  SOURCE,
  write,
} from "../support/entities-api";
import { note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import { setSourceEnabled } from "../support/test-store";

it.live(linkLayer)("entities.get evidence", (test) => {
  test.effect(
    "cites the winning assertion and flags a receipt that becomes hidden",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_evidence";
        const get = yield* entitiesApi;
        const from = yield* write(
          org,
          SOURCE,
          note(1, { title: "Public receipt" })
        );
        const to = yield* write(org, SOURCE, note(2));
        const hidden = yield* write(
          org,
          SECONDARY,
          note(3, { title: "Secret receipt" })
        );
        const evidence = [from, hidden].map(({ id }) => ({
          eventId: id,
          field: "title" as const,
          span: { start: 0, end: 6 },
        }));
        const endpoints = { from: from.id, to: to.id };
        yield* assertLinks(org, [
          { ...endpoints, evidence, tier: "confirmed", decidedBy: "per_ana" },
          {
            ...endpoints,
            evidence: [{ eventId: to.id }],
            linkerVersion: "2.0",
          },
        ]);

        const [link] = opened(yield* get(org, from)).links;
        if (link === undefined) {
          return yield* Effect.die(new Error("Expected a visible link"));
        }
        const { ref } = link;
        const concise = opened(yield* get(org, ref));
        expect(concise.entity).toMatchObject({
          ref,
          from,
          to,
          tier: "confirmed",
          evidence: [from.id, hidden.id],
        });
        expect(concise.links).toEqual([]);
        const citations = concise.evidence.map(({ ref: event, quote }) => ({
          event,
          quote,
        }));
        expect(citations).toEqual([
          { event: from, quote: undefined },
          { event: hidden, quote: undefined },
        ]);

        const detailed = () =>
          Effect.map(get(org, ref, { format: "detailed" }), opened);
        expect((yield* detailed()).evidence).toMatchObject([
          { ref: from, forLink: ref, field: "title", quote: "Public" },
          { ref: hidden, forLink: ref, field: "title", quote: "Secret" },
        ]);

        yield* setSourceEnabled(org, SECONDARY, false);
        const redacted = yield* detailed();
        expect(redacted.entity).toMatchObject({
          evidence: [from.id],
          evidenceUnavailable: true,
        });
        expect(redacted.evidence).toMatchObject([
          { ref: from, forLink: ref, quote: "Public" },
        ]);
        const nested = opened(yield* get(org, from, { format: "detailed" }));
        expect(nested.links).toMatchObject([
          { ref, evidence: [from.id], evidenceUnavailable: true },
        ]);
        for (const view of [redacted, nested]) {
          const json = JSON.stringify(view);
          expect(json).not.toContain(hidden.id);
          expect(json).not.toContain("Secret");
        }
        expect(yield* get("org_entity_foreign", ref)).toEqual(notFound);
      }).pipe(Effect.scoped)
  );

  test.effect(
    "drops links and their citations together when the detailed response reaches its budget",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_budget";
        const get = yield* entitiesApi;
        const text = '"'.repeat(MAX_QUOTE + 20);
        const from = yield* write(org, SOURCE, note(1, { text }));
        const targets = yield* Effect.forEach([2, 3, 4, 5], (n) =>
          write(org, SOURCE, note(n))
        );
        const evidence = Array.from({ length: 20 }, (_, start) => ({
          eventId: from.id,
          field: "text" as const,
          span: { start, end: start + MAX_QUOTE },
        }));
        yield* assertLinks(
          org,
          targets.map(({ id }) => ({ from: from.id, to: id, evidence }))
        );

        const concise = opened(yield* get(org, from));
        expect(concise.links).toHaveLength(targets.length);
        expect(concise.omitted).toBeUndefined();

        const detailed = opened(yield* get(org, from, { format: "detailed" }));
        expect(fits(detailed)).toBe(true);
        expect(detailed.omitted).toBeDefined();
        expect(detailed.entity.ref).toEqual(from);
        expect(detailed.links.length).toBeGreaterThan(0);
        expect(detailed.links.length).toBeLessThan(concise.links.length);
        expect(detailed.evidence.filter(({ forLink }) => forLink)).toHaveLength(
          detailed.links.length * evidence.length
        );
        expect(
          new Set(
            detailed.evidence.flatMap(({ forLink }) =>
              forLink ? [forLink.id] : []
            )
          )
        ).toEqual(new Set(detailed.links.map(({ ref }) => ref.id)));
      }).pipe(Effect.scoped)
  );
});
