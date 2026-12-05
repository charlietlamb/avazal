import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { LinkStore } from "../../src/links/store/link-store";
import { EventId } from "../../src/schema/ids";
import { MAX_EVENT_LINKS } from "../../src/schema/links-list";
import { live, note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import {
  append,
  asViewer,
  createdIds,
  seedSource,
  setSourceEnabled,
} from "../support/test-store";

const SOURCE = "src_event_links";
const PR = "pr:acme/app:1";
const MISSING = `evt_${"m".repeat(26)}`;
const ticket = (n: number) => `ticket:ENG-${n}`;

const linksOf = (org: string, id: string) =>
  Effect.flatMap(Effect.orDie(Schema.decodeUnknown(EventId)(id)), (event) =>
    Effect.flatMap(LinkStore, (store) => store.eventLinks(event))
  ).pipe(asViewer(org));

const seed = (org: string, subject = PR) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    const [id] = createdIds(
      yield* append(
        org,
        live(SOURCE, [note(1, { title: "Fix the login bug", subject })])
      )
    );
    return id ?? "";
  });

const targets = (items: ReadonlyArray<{ to: string }>) =>
  items.map((item) => item.to);

it.live(linkLayer)("event links", (test) => {
  test.effect(
    "ranks work-level links first, then by confidence with unscored tiers first, reaches links on the event's subject, and carries a tier on every item",
    () =>
      Effect.gen(function* () {
        const org = "org_event_links_rank";
        const id = yield* seed(org);
        yield* assertLinks(org, [
          { from: id, to: ticket(1), confidence: 0.5 },
          { from: PR, to: ticket(2), confidence: 0.8 },
          {
            from: id,
            to: ticket(3),
            tier: "confirmed",
            decidedBy: "per_ana",
            confidence: 1,
          },
          { from: ticket(9), to: ticket(8) },
          { from: id, to: ticket(4), rel: "about", confidence: 0.4 },
        ]);
        const items = yield* linksOf(org, id);
        expect(targets(items)).toEqual([
          ticket(4),
          ticket(3),
          ticket(2),
          ticket(1),
        ]);
        expect(items.map((item) => item.tier)).toEqual([
          "extracted",
          "confirmed",
          "extracted",
          "extracted",
        ]);
        expect(items.every((item) => item.basis.length > 0)).toBe(true);
      })
  );

  test.effect("includes envelope refs, which carry no score", () =>
    Effect.gen(function* () {
      const org = "org_event_links_envelope";
      yield* seedSource(org, SOURCE);
      const [id] = createdIds(
        yield* append(
          org,
          live(SOURCE, [note(1, { refs: [{ to: ticket(1), rel: "fixes" }] })])
        )
      );
      const items = yield* linksOf(org, id ?? "");
      expect(items).toMatchObject([
        { to: ticket(1), rel: "implements", tier: "asserted", evidence: [] },
      ]);
    })
  );

  test.effect("quotes the evidence each link cites", () =>
    Effect.gen(function* () {
      const org = "org_event_links_evidence";
      const id = yield* seed(org);
      const evidence = [
        { eventId: id, field: "title" as const, span: { start: 4, end: 7 } },
      ];
      yield* assertLinks(org, [{ from: id, to: ticket(1), evidence }]);
      const [item] = yield* linksOf(org, id);
      expect(item?.evidence).toMatchObject([
        { _tag: "quoted", eventId: id, field: "title", quote: "the" },
      ]);
    })
  );

  test.effect("hides a rejected pair, in both directions", () =>
    Effect.gen(function* () {
      const org = "org_event_links_rejected";
      const id = yield* seed(org);
      yield* assertLinks(org, [
        { from: id, to: ticket(1) },
        { from: id, to: ticket(2) },
      ]);
      expect(targets(yield* linksOf(org, id))).toEqual([ticket(1), ticket(2)]);
      yield* assertLinks(org, [
        {
          from: ticket(1),
          to: id,
          tier: "rejected",
          decidedBy: "per_ana",
          confidence: 1,
        },
      ]);
      expect(targets(yield* linksOf(org, id))).toEqual([ticket(2)]);
    })
  );

  test.effect("caps the list", () =>
    Effect.gen(function* () {
      const org = "org_event_links_cap";
      const id = yield* seed(org);
      yield* assertLinks(
        org,
        Array.from({ length: MAX_EVENT_LINKS + 5 }, (_, n) => ({
          from: id,
          to: ticket(n),
        }))
      );
      expect((yield* linksOf(org, id)).length).toBe(MAX_EVENT_LINKS);
    })
  );

  test.effect("refuses an unknown, foreign or hidden event", () =>
    Effect.gen(function* () {
      const org = "org_event_links_hidden";
      const id = yield* seed(org);
      yield* assertLinks(org, [{ from: id, to: ticket(1) }]);
      const refused = (viewerOrg: string, event: string) =>
        Effect.flip(linksOf(viewerOrg, event));
      expect(yield* refused(org, MISSING)).toMatchObject({
        _tag: "EventNotFound",
      });
      expect(yield* refused("org_event_links_other", id)).toMatchObject({
        _tag: "EventNotFound",
      });
      yield* setSourceEnabled(org, SOURCE, false);
      expect(yield* refused(org, id)).toMatchObject({ _tag: "EventNotFound" });
    })
  );
});
