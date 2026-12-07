import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { EventQuery } from "../../src/schema/events-get";
import { sealBody } from "../../src/store/event-body";
import { EventStore } from "../../src/store/event-store";
import { live, note } from "../support/notes";
import {
  append,
  asViewer,
  createdIds,
  execute,
  seedSource,
  setSourceEnabled,
  storeLayer,
} from "../support/test-store";

const SOURCE = "src_event_get";
const MISSING = `evt_${"m".repeat(26)}`;
const HINT = "Pass an event id this organization can see";

const getEvent = (
  org: string,
  id: string,
  format: "concise" | "detailed" = "concise"
) =>
  Effect.flatMap(
    Effect.orDie(Schema.decodeUnknown(EventQuery)({ id, format })),
    (query) => Effect.flatMap(EventStore, (store) => store.event(query))
  ).pipe(asViewer(org));

const refused = (org: string, id: string) => Effect.flip(getEvent(org, id));

const seed = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    const [id] = createdIds(
      yield* append(
        org,
        live(SOURCE, [
          note(1, { title: "Fix login", text: "Body of the note" }),
        ])
      )
    );
    return id ?? "";
  });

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

it.live(storeLayer())("events.get", (test) => {
  test.effect("opens a visible event in the requested format", () =>
    Effect.gen(function* () {
      const org = "org_event_get";
      const id = yield* seed(org);
      const concise = yield* getEvent(org, id);
      expect(concise).toMatchObject({ id, title: "Fix login" });
      expect(concise.text).toBeUndefined();
      expect((yield* getEvent(org, id, "detailed")).text).toBe(
        "Body of the note"
      );
    })
  );

  test.effect("drops a stored link that is not http or https", () =>
    Effect.gen(function* () {
      const org = "org_event_get_url";
      const id = yield* seed(org);
      const storeUrl = (url: string) =>
        Effect.flatMap(
          sealBody(ledgerScope(org, SOURCE), org, id, { title: "Fix", url }),
          (sealed) =>
            execute(
              sql`update ledger.events set body = ${sealed} where org_id = ${org} and id = ${id}`
            )
        );
      const detailedUrl = Effect.map(
        getEvent(org, id, "detailed"),
        (event) => event.url
      );
      yield* storeUrl("javascript:alert(1)");
      expect(yield* detailedUrl).toBeUndefined();
      yield* storeUrl("data:text/html,<script>1</script>");
      expect(yield* detailedUrl).toBeUndefined();
      yield* storeUrl("https://github.com/acme/app/pull/1");
      expect(yield* detailedUrl).toBe("https://github.com/acme/app/pull/1");
    })
  );

  test.effect("refuses an unknown event and another organization's", () =>
    Effect.gen(function* () {
      const id = yield* seed("org_event_get_owner");
      expect(yield* refused("org_event_get_owner", MISSING)).toMatchObject({
        _tag: "EventNotFound",
        ref: MISSING,
        hint: HINT,
      });
      expect(yield* refused("org_event_get_other", id)).toMatchObject({
        _tag: "EventNotFound",
        ref: id,
        hint: HINT,
      });
    })
  );

  for (const [index, { name, hide }] of hides.entries()) {
    test.effect(`refuses an event once ${name}`, () =>
      Effect.gen(function* () {
        const org = `org_event_get_hidden_${index}`;
        const id = yield* seed(org);
        expect(yield* getEvent(org, id)).toMatchObject({ id });
        yield* hide(org);
        expect(yield* refused(org, id)).toMatchObject({
          _tag: "EventNotFound",
          ref: id,
        });
      })
    );
  }
});
