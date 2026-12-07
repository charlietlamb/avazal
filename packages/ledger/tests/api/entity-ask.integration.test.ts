import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  ask,
  askId,
  CHARLIE,
  DAN,
  inboxLayer,
  join,
  post,
} from "../inbox/inbox-support";
import { entitiesApi, notFound, opened } from "../support/entities-api";
import { message } from "../work/work-support";

it.live(inboxLayer)("entities.get ask", (test) => {
  test.effect(
    "opens an ask with its thread for its addressee and hides it from everyone else",
    () =>
      Effect.gen(function* () {
        const org = "org_entity_ask";
        const get = yield* entitiesApi;
        yield* join(org, CHARLIE);
        yield* join(org, DAN);
        const event = yield* post(org, message(1));
        const ref = { kind: "ask" as const, id: askId(1) };
        yield* ask(org, { id: ref.id, root: message(1), event });

        const view = opened(yield* get(org, ref, { person: "per_charlie" }));
        expect(view).toMatchObject({
          entity: {
            ref,
            uri: `avazal-ledger://organizations/${org}/entities/ask/${ref.id}`,
            item: { ask: ref.id, stage: "needsYou" },
            thread: [expect.objectContaining({ id: event })],
            files: [{ name: "export.csv" }],
          },
          links: [],
          evidence: [],
        });
        expect(yield* get(org, ref, { person: "per_dan" })).toEqual(notFound);
        expect(
          yield* get("org_entity_ask_other", ref, { person: "per_charlie" })
        ).toEqual(notFound);
        expect(
          yield* get(
            org,
            { kind: "ask", id: askId(2) },
            {
              person: "per_charlie",
            }
          )
        ).toEqual(notFound);
      }).pipe(Effect.scoped)
  );
});
