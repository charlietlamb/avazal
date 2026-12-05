import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import {
  entitiesApi,
  notFound,
  opened,
  SECONDARY,
  SOURCE,
  write,
} from "../support/entities-api";
import { assignActor, moveMember, openWork, workId } from "../support/graph";
import { note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import { atNextSeq, setSourceEnabled } from "../support/test-store";

it.live(linkLayer)("entities.get", (test) => {
  test.effect(
    "omits links with unseen or hidden endpoints even when the link ref is known",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_endpoints";
        const get = yield* entitiesApi;
        const event = yield* write(org, SOURCE, note(1));
        const subject = { kind: "subject" as const, id: "pr:acme/app:1" };
        yield* assertLinks(org, [{ from: subject.id, to: event.id }]);
        const unseen = yield* get(org, subject);
        expect(unseen).toEqual(notFound);
        expect(opened(yield* get(org, event)).links).toEqual([]);

        const observed = yield* write(
          org,
          SECONDARY,
          note(2, { subject: subject.id })
        );
        yield* assertLinks(org, [{ from: event.id, to: observed.id }]);
        expect(opened(yield* get(org, subject)).entity).toMatchObject({
          ref: subject,
          latestEvent: observed,
        });
        const { links } = opened(yield* get(org, event));
        expect(links.map(({ from, to }) => ({ from, to }))).toEqual([
          { from: subject, to: event },
          { from: event, to: observed },
        ]);
        for (const { ref } of links) {
          expect(opened(yield* get(org, ref)).entity.ref).toEqual(ref);
        }

        yield* setSourceEnabled(org, SECONDARY, false);
        expect(yield* get(org, subject)).toEqual(unseen);
        expect(yield* get(org, observed)).toEqual(unseen);
        expect(opened(yield* get(org, event)).links).toEqual([]);
        for (const { ref } of links) {
          expect(yield* get(org, ref)).toEqual(unseen);
        }
      }).pipe(Effect.scoped)
  );

  test.effect(
    "includes an older current event's edge in the subject view",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_subject_history";
        const get = yield* entitiesApi;
        const subject = { kind: "subject" as const, id: "ticket:ENG-7" };
        const older = yield* write(
          org,
          SECONDARY,
          note(1, {
            subject: subject.id,
            occurredAt: "2026-12-01T00:00:00Z",
          })
        );
        const latest = yield* write(
          org,
          SOURCE,
          note(2, {
            subject: subject.id,
            occurredAt: "2026-12-02T00:00:00Z",
          })
        );
        const other = yield* write(org, SOURCE, note(3));
        yield* assertLinks(org, [{ from: other.id, to: older.id }]);

        const view = opened(yield* get(org, subject));
        expect(view.entity).toMatchObject({
          ref: subject,
          latestEvent: latest,
        });
        expect(view.links).toMatchObject([{ from: other, to: older }]);

        yield* setSourceEnabled(org, SECONDARY, false);
        const redacted = opened(yield* get(org, subject));
        expect(redacted.entity).toMatchObject({ latestEvent: latest });
        expect(redacted.links).toEqual([]);
      }).pipe(Effect.scoped)
  );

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
    "reads person, source and work in their org but refuses source summaries to runs",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_kinds";
        const get = yield* entitiesApi;
        const actor = "slack:user:T1:U1";
        const subject = { kind: "subject" as const, id: "ticket:ENG-1" };
        const event = yield* write(
          org,
          SOURCE,
          note(1, {
            actor,
            subject: subject.id,
            occurredAt: "2026-11-01T00:00:00Z",
          })
        );
        const person = { kind: "person" as const, id: "per_alex" };
        const work = { kind: "work" as const, id: workId("a") };
        const source = { kind: "source" as const, id: SOURCE };
        yield* assignActor(org, actor, person.id);
        yield* openWork(org, work.id, [subject.id]);

        for (const [ref, fields] of [
          [person, { title: person.id }],
          [work, { anchor: subject, title: "note 1" }],
          [source, { sourceKind: "webhook", lastEvent: event }],
        ] as const) {
          expect(opened(yield* get(org, ref))).toMatchObject({
            entity: { ref, ...fields },
            evidence: [{ ref: event }],
            links: [],
          });
          expect(yield* get("org_entity_foreign", ref)).toEqual(notFound);
        }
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
        yield* assertLinks(org, [
          {
            from: deploy,
            to: subject.id,
            rel: "about",
            tier: "auto",
            evidence: [{ eventId: autoOnly.id }],
          },
        ]);
        const withOverlay = opened(yield* get(org, work));
        expect(withOverlay.entity.title).toBe("note 1");
        expect(withOverlay.links).toMatchObject([{ tier: "auto" }]);
        expect(withOverlay.evidence).toMatchObject([
          { ref: event },
          { ref: autoOnly, forLink: { kind: "link" } },
        ]);
        const run = { credential: "run" as const };
        expect(opened(yield* get(org, event, run)).entity).toMatchObject({
          ref: event,
          sourceId: source.id,
        });
        expect(yield* get(org, source, run)).toMatchObject({
          status: 403,
          body: { _tag: "CredentialRefused" },
        });
        expect(yield* get("org_entity_foreign", event)).toEqual(notFound);
      }).pipe(Effect.scoped)
  );
});
