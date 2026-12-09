import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  entitiesApi,
  notFound,
  opened,
  SECONDARY,
  SOURCE,
  write,
} from "../support/entities-api";
import { assignActor, openWork, workId } from "../support/graph";
import { note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import { setSourceEnabled } from "../support/test-store";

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
            text: "Fixes the sync anchor for Acme.",
            url: "https://tickets.test/ENG-7",
          })
        );
        const other = yield* write(org, SOURCE, note(3));
        yield* assertLinks(org, [{ from: other.id, to: older.id }]);

        const view = opened(yield* get(org, subject));
        expect(view.entity).toMatchObject({
          ref: subject,
          latestEvent: latest,
        });
        expect(view.entity).not.toHaveProperty("text");
        expect(
          opened(yield* get(org, subject, { format: "detailed" })).entity
        ).toMatchObject({
          text: "Fixes the sync anchor for Acme.",
          url: "https://tickets.test/ENG-7",
        });
        expect(view.links).toMatchObject([{ from: other, to: older }]);

        yield* setSourceEnabled(org, SECONDARY, false);
        const redacted = opened(yield* get(org, subject));
        expect(redacted.entity).toMatchObject({ latestEvent: latest });
        expect(redacted.links).toEqual([]);
      }).pipe(Effect.scoped)
  );

  test.effect(
    "lists what a release contains ahead of its checks, once per linked entity",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_release";
        const get = yield* entitiesApi;
        const release = { kind: "subject" as const, id: "pr:acme/app:100" };
        const feature = "pr:acme/app:1";
        const fix = "pr:acme/app:2";
        const ticket = "ticket:ENG-1";
        for (const subject of [feature, fix, ticket]) {
          yield* write(org, SOURCE, note(subject, { subject }));
        }
        for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
          yield* write(
            org,
            SOURCE,
            note(`check ${n}`, {
              subject: `check:acme/app:${n}`,
              refs: [{ to: release.id, rel: "child_of" }],
            })
          );
        }
        for (const n of [1, 2]) {
          yield* write(
            org,
            SOURCE,
            note(`release ${n}`, {
              subject: release.id,
              refs: [
                { to: feature, rel: "refs" },
                { to: fix, rel: "refs" },
                { to: ticket, rel: "touches" },
              ],
            })
          );
        }

        const { links } = opened(yield* get(org, release));
        const contents = links.filter(({ title }) => title !== "child_of");
        expect(
          contents.map(({ title, to }) => `${title} ${to.id}`).toSorted()
        ).toEqual([`refs ${feature}`, `refs ${fix}`, `touches ${ticket}`]);
        expect(links.slice(0, contents.length)).toEqual(contents);
        expect(links).toHaveLength(contents.length + 8);
      }).pipe(Effect.scoped)
  );

  test.effect(
    "lists what a release ships first, even when other links fill the view",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_release_ships";
        const get = yield* entitiesApi;
        const release = { kind: "subject" as const, id: "pr:acme/app:100" };
        const shipped = ["pr:acme/app:1", "pr:acme/app:2"];
        for (const subject of shipped) {
          yield* write(org, SOURCE, note(subject, { subject }));
        }
        for (const n of Array.from({ length: 30 }, (_, i) => i)) {
          yield* write(
            org,
            SOURCE,
            note(`mention ${n}`, {
              subject: `msg:${n}`,
              refs: [{ to: release.id, rel: "mentions" }],
            })
          );
        }
        yield* write(
          org,
          SOURCE,
          note("release", {
            subject: release.id,
            refs: shipped.map((to) => ({ to, rel: "ships" })),
          })
        );

        const { links } = opened(yield* get(org, release));
        expect(
          links
            .slice(0, 2)
            .map(({ title, to }) => `${title} ${to.id}`)
            .toSorted()
        ).toEqual(shipped.map((to) => `ships ${to}`));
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
