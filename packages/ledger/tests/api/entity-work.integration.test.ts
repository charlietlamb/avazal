import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import { fits } from "../../src/api/budget";
import { textArray } from "../../src/store/pg-array";
import {
  entitiesApi,
  notFound,
  opened,
  SECONDARY,
  SOURCE,
  write,
} from "../support/entities-api";
import { moveMember, openWork, workId } from "../support/graph";
import { live, note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import {
  append,
  atNextSeq,
  seedSource,
  setSourceEnabled,
} from "../support/test-store";

const HUGE_WORK_MEMBERS = 2169;
const APPEND_BATCH = 100;
const HUGE_WORK_MILLIS = 5000;

it.live(linkLayer)("entities.get work", (test) => {
  test.effect(
    "preserves a merged work reference while its old anchor is visible",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_merged_work";
        const get = yield* entitiesApi;
        const anchor = { kind: "subject" as const, id: "ticket:ENG-8" };
        const destination = "pr:acme/app:8";
        const old = { kind: "work" as const, id: workId("b") };
        const target = { kind: "work" as const, id: workId("a") };
        const receipt = yield* write(
          org,
          SECONDARY,
          note(1, { subject: anchor.id })
        );
        yield* write(org, SOURCE, note(2, { subject: destination }));
        yield* openWork(org, old.id, [anchor.id]);
        yield* openWork(org, target.id, [destination]);
        yield* moveMember(org, anchor.id, target.id);
        yield* atNextSeq(org, () => [
          sql`update ledger.work_items set state = 'merged', merged_into = ${target.id}
          where org_id = ${org} and id = ${old.id}`,
        ]);

        const merged = opened(yield* get(org, old));
        expect(merged.entity).toMatchObject({
          ref: old,
          anchor,
          mergedInto: target.id,
        });
        expect(merged.evidence).toMatchObject([{ ref: receipt }]);
        yield* setSourceEnabled(org, SECONDARY, false);
        expect(yield* get(org, old)).toEqual(notFound);
        expect(opened(yield* get(org, target)).entity.ref).toEqual(target);
      }).pipe(Effect.scoped)
  );

  test.effect(
    "does not elevate evidence reached only through an auto member",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_work_overlay";
        const get = yield* entitiesApi;
        const subject = { kind: "subject" as const, id: "ticket:ENG-1" };
        const event = yield* write(
          org,
          SOURCE,
          note(1, { subject: subject.id, occurredAt: "2026-11-01T00:00:00Z" })
        );
        const work = { kind: "work" as const, id: workId("a") };
        yield* openWork(org, work.id, [subject.id]);
        const deploy = "github:acme/app/deployments/1";
        const autoOnly = yield* write(
          org,
          SOURCE,
          note(2, {
            subject: deploy,
            title: "Deployment succeeded",
            type: "github.deployment.succeeded",
            occurredAt: "2026-11-02T00:00:00Z",
          })
        );
        yield* atNextSeq(org, (seq) => [
          sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
            values (${org}, ${deploy}, ${work.id}, 'auto', ${seq})`,
        ]);
        const unrelated = yield* write(org, SOURCE, note(3));
        yield* assertLinks(org, [
          {
            from: deploy,
            to: subject.id,
            rel: "about",
            tier: "auto",
            evidence: [{ eventId: autoOnly.id }],
          },
          {
            from: autoOnly.id,
            to: unrelated.id,
            rel: "ships",
            tier: "confirmed",
            decidedBy: "per_alex",
            evidence: [{ eventId: autoOnly.id }],
          },
        ]);
        const withOverlay = opened(yield* get(org, work));
        expect(withOverlay.entity).toMatchObject({
          title: "note 1",
          key: subject.id,
          board: "todo",
          state: "open",
          members: expect.arrayContaining([
            { subject: deploy, kind: "auto" },
            expect.objectContaining({ subject: subject.id, kind: "part_of" }),
          ]),
          waiting: [],
        });
        expect(withOverlay.links.map(({ tier }) => tier)).toEqual(["auto"]);
        expect(opened(yield* get(org, autoOnly)).links).toContainEqual(
          expect.objectContaining({ tier: "confirmed", to: unrelated })
        );
        expect(withOverlay.evidence).toEqual([
          expect.objectContaining({ ref: event }),
          expect.objectContaining({
            ref: autoOnly,
            forLink: withOverlay.links[0]?.ref,
          }),
        ]);
      }).pipe(Effect.scoped)
  );

  test.effect(
    "returns a work item with thousands of members trimmed to the budget",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_huge_work";
        const get = yield* entitiesApi;
        const subjects = Array.from(
          { length: HUGE_WORK_MEMBERS },
          (_, index) => `note:huge-${index}`
        );
        yield* seedSource(org, SOURCE);
        yield* Effect.forEach(
          Arr.chunksOf(subjects, APPEND_BATCH),
          (batch) =>
            append(
              org,
              live(
                SOURCE,
                batch.map((subject) => note(subject, { subject }))
              )
            ),
          { discard: true }
        );
        const work = { kind: "work" as const, id: workId("a") };
        yield* atNextSeq(org, (seq) => [
          sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq)
            values (${org}, ${work.id}, 'closed', ${subjects[0]}, now(), now(), ${seq})`,
          sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
            select ${org}, s, ${work.id}, 'part_of', ${seq} from unnest(${textArray(subjects)}) s`,
        ]);

        for (const format of ["concise", "detailed"] as const) {
          const started = performance.now();
          const view = opened(yield* get(org, work, { format }));
          expect(performance.now() - started).toBeLessThan(HUGE_WORK_MILLIS);
          expect(fits(view)).toBe(true);
          expect(view.omitted).toBeDefined();
          expect(view.entity).toMatchObject({ ref: work, state: "closed" });
          expect(
            "members" in view.entity ? view.entity.members.length : 0
          ).toBeGreaterThan(0);
        }
      }).pipe(Effect.scoped)
  );
});
