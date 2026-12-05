import { expect } from "bun:test";
import type { Keyring } from "@avazal/crypto/keys/keyring";
import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { it } from "@avazal/testing/effect-test";
import {
  HttpApi,
  HttpApiBuilder,
  HttpServer,
  HttpServerRequest,
} from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { CallerShape, type Credential } from "../../src/api/caller";
import { EntitiesApi } from "../../src/api/groups/entities-api";
import { EntitiesLive } from "../../src/api/handlers/entities-handlers";
import { LedgerAuthentication } from "../../src/api/ledger-authentication";
import type { LedgerDatabase } from "../../src/db/ledger-database";
import { KeyRequired } from "../../src/schema/api-errors";
import { type EntityQuery, EntityView } from "../../src/schema/entities-get";
import { assignActor, moveMember, openWork, workId } from "../support/graph";
import { live, note } from "../support/notes";
import { assertLinks, linkLayer } from "../support/test-links";
import {
  append,
  atNextSeq,
  seedSource,
  setSourceEnabled,
} from "../support/test-store";

class EntitiesOnly extends HttpApi.make("ledger").add(EntitiesApi) {}

const callerHeader = Schema.decodeUnknown(Schema.parseJson(CallerShape));
const authentication = Layer.succeed(
  LedgerAuthentication,
  Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    callerHeader(request.headers["x-test-caller"]).pipe(
      Effect.mapError(() => new KeyRequired({ hint: "No caller" }))
    )
  )
);

const entitiesApi = Effect.gen(function* () {
  const services = yield* Effect.context<LedgerDatabase | Cipher | Keyring>();
  const { handler } = yield* Effect.acquireRelease(
    Effect.sync(() =>
      HttpApiBuilder.toWebHandler(
        Layer.mergeAll(
          HttpApiBuilder.api(EntitiesOnly).pipe(
            Layer.provide(EntitiesLive),
            Layer.provide(Layer.succeedContext(services)),
            Layer.provide(authentication)
          ),
          HttpServer.layerContext
        )
      )
    ),
    ({ dispose }) => Effect.promise(dispose)
  );
  return (
    orgId: string,
    ref: (typeof EntityQuery.Encoded)["ref"],
    {
      format,
      credential = "key",
    }: {
      format?: (typeof EntityQuery.Encoded)["format"];
      credential?: Credential;
    } = {}
  ) =>
    Effect.promise(async () => {
      const response = await handler(
        new Request("http://ledger.test/v1/entities.get", {
          method: "POST",
          body: JSON.stringify({ ref, format }),
          headers: {
            "content-type": "application/json",
            "x-test-caller": JSON.stringify({
              orgId,
              credential,
              principal: "key_test",
              person: "per_key_test",
              role: "member",
              scopes: ["ledger:read"],
            }),
          },
        })
      );
      const body: unknown = await response.json();
      return { status: response.status, body };
    });
});

const decodeView = Schema.decodeUnknownSync(Schema.encodedSchema(EntityView), {
  onExcessProperty: "error",
});
const opened = (result: { status: number; body: unknown }) => {
  expect(result.status).toBe(200);
  return decodeView(result.body);
};
const notFound = expect.objectContaining({
  status: 404,
  body: expect.objectContaining({ _tag: "EntityNotFound" }),
});

const SOURCE = "src_entity_read";
const SECONDARY = "src_entity_secondary";

const write = (org: string, source: string, item: ReturnType<typeof note>) =>
  Effect.gen(function* () {
    yield* seedSource(org, source);
    const [result] = yield* append(org, live(source, [item]));
    if (result?._tag === "created") {
      return { kind: "event" as const, id: result.event.id };
    }
    return yield* Effect.die(
      new Error("Expected the fixture to append an event")
    );
  });

it.live(linkLayer)("entities.get", (test) => {
  test.effect(
    "quotes only visible evidence and flags a receipt that becomes hidden",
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
        yield* assertLinks(org, [{ from: from.id, to: to.id, evidence }]);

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
          tier: "extracted",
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
          note(1, { actor, subject: subject.id })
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
