import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";
import { peopleDirectory } from "../../src/api/services/people-directory";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { ProfileContacts } from "../../src/identity/match/contacts/profile-contacts";
import {
  IdentityMatcher,
  IdentityMatcherLive,
} from "../../src/identity/match/identity-matcher";
import { PhotoReader } from "../../src/identity/match/photo-reader";
import { saveRoster } from "../../src/identity/match/store/roster";
import { LinkStore } from "../../src/links/store/link-store";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { EventStore } from "../../src/store/event-store";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, note } from "../support/notes";
import { append, asViewer, seedSource, withStore } from "../support/test-store";
import { FIXTURE, precisionRecall } from "./match-fixtures";

const ORG = "org_identity_matcher";
const SOURCE = "src_people";
const byId = new Map(
  FIXTURE.map((actor) => [actor.actor.split(":").at(-1), actor])
);

const imageOf = (actor: string) => {
  const id = actor.split(":").at(-1);
  return actor.startsWith("slack:")
    ? `https://avatars.slack-edge.com/${id}.jpg`
    : `https://avatars.githubusercontent.com/${id}`;
};

const FakeContacts = Layer.succeed(ProfileContacts, {
  read: (_orgId, actors) =>
    Effect.succeed(
      new Map(
        actors.flatMap((actor) => {
          const found = FIXTURE.find((one) => one.actor === actor);
          return found && !actor.startsWith("linear:")
            ? [
                [
                  actor,
                  {
                    names: found.profileNames ?? [],
                    emails: found.emails ?? [],
                  },
                ] as const,
              ]
            : [];
        })
      )
    ),
});

const FakePhotos = Layer.succeed(PhotoReader, {
  print: (url) => {
    const id = new URL(url).pathname.split("/").at(-1)?.replace(".jpg", "");
    const photo = byId.get(id)?.photo;
    return Effect.succeed(
      Option.some(
        photo
          ? { kind: "custom" as const, hash: photo }
          : { kind: "generic" as const }
      )
    );
  },
});

const layer = withStore(
  Layer.mergeAll(
    EventStoreLive,
    LinkStoreLive,
    IdentityMatcherLive.pipe(
      Layer.provide(Layer.merge(FakeContacts, FakePhotos))
    )
  )
);

const seed = Effect.gen(function* () {
  yield* seedSource(ORG, SOURCE);
  const events = FIXTURE.filter(
    ({ actor }) => !actor.startsWith("linear:")
  ).map(({ actor, name }, index) => {
    const item = note(index, { actor });
    return {
      ...item,
      event: {
        ...item.event,
        data: { actorName: name, actorImage: imageOf(actor) },
      },
    };
  });
  yield* append(ORG, live(SOURCE, events));
  const linear = FIXTURE.filter(({ actor }) => actor.startsWith("linear:"));
  yield* saveRoster(
    yield* LedgerDatabase,
    ORG,
    linear.map(({ actor, name, emails }) => ({
      actor,
      contact: { names: [name], emails: emails ?? [] },
    }))
  );
});

const directory = Effect.gen(function* () {
  const joins = yield* (yield* LinkStore).identities({});
  const seen = yield* (yield* EventStore).actors();
  return peopleDirectory({ items: [] } as never, joins, seen);
}).pipe(asViewer(ORG), Effect.orDie);

const suggestions = Effect.flatMap(LinkStore, (store) =>
  store.identities({ suggested: true })
).pipe(asViewer(ORG), Effect.orDie);

it.live(layer)("identity matcher", (test) => {
  test.effect(
    "links the same person across Slack, GitHub and Linear, and suggests the unsure one",
    () =>
      Effect.gen(function* () {
        yield* seed;
        const matcher = yield* IdentityMatcher;
        const written = yield* matcher.match(ORG);
        expect(written).toBeGreaterThan(0);

        const { items } = yield* directory;
        const groups = items
          .filter((person) => person.accounts.length > 1)
          .map((person) =>
            person.accounts.map((account) => account.actor as string).toSorted()
          );
        expect(groups.toSorted()).toEqual([
          ["github:user:ay-rod", "linear:user:L-AY", "slack:user:T1:UAY"],
          ["github:user:johnyeocx", "slack:user:T1:UJY"],
          ["github:user:og2701", "slack:user:T1:UOW"],
        ]);
        expect(items.some((person) => person.name === "Ayush Rodrigues")).toBe(
          false
        );
        expect(items.map((person) => person.name)).toContain("John Smith");
        expect(items.map((person) => person.name)).toContain("Sam");

        const pending = yield* suggestions;
        expect(pending.map((row) => [row.actor, row.method])).toEqual([
          ["github:user:SirTenzin", "match-nearphoto"],
        ]);
        const all = [
          ...groups,
          ...pending.map((row) => [row.actor as string, "slack:user:T1:UTA"]),
        ];
        expect(precisionRecall(all)).toEqual({ precision: 1, recall: 1 });

        expect(yield* matcher.match(ORG)).toBe(0);
      })
  );
});
