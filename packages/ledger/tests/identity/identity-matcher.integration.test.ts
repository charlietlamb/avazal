import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { peopleDirectory } from "../../src/api/services/people-directory";
import { LedgerDatabase } from "../../src/db/ledger-database";
import {
  IdentityMatcher,
  IdentityMatcherLive,
} from "../../src/identity/match/identity-matcher";
import {
  refreshProfiles,
  staleBefore,
} from "../../src/identity/match/refresh-profiles";
import {
  dueOrgs,
  readProfiles,
} from "../../src/identity/match/store/actor-profiles";
import {
  readKnownActors,
  saveRoster,
} from "../../src/identity/match/store/roster";
import { LinkStore } from "../../src/links/store/link-store";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { EventStore } from "../../src/store/event-store";
import { EventStoreLive } from "../../src/store/event-store-live";
import { wholeOrg } from "../../src/store/visible";
import { readWatermark } from "../../src/store/watermark";
import { asViewer, withStore } from "../support/test-store";
import {
  DAY_MS,
  FailingContacts,
  FailingPhotos,
  FakeContacts,
  FakePhotos,
  ORG,
  seed,
} from "./match-fakes";
import { precisionRecall } from "./match-fixtures";

const layer = withStore(
  Layer.mergeAll(
    EventStoreLive,
    LinkStoreLive,
    IdentityMatcherLive.pipe(
      Layer.provide(Layer.merge(FakeContacts, FakePhotos))
    )
  )
);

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
        const team = (name: string) =>
          items.find((person) => person.name === name)?.team;
        expect(["Ayush", "John", "Owen", "Tanvir Ahmed"].map(team)).toEqual([
          true,
          true,
          true,
          true,
        ]);
        expect(team("John Smith")).toBe(false);

        const pending = yield* suggestions;
        const suggestedFor: Record<string, string> = {
          "github:user:SirTenzin": "slack:user:T1:UTA",
          "github:user:sam": "slack:user:T1:USA",
        };
        expect(
          pending.map((row) => [row.actor, row.method]).toSorted()
        ).toEqual([
          ["github:user:SirTenzin", "match-nearphoto"],
          ["github:user:sam", "match-firstname-unique"],
        ]);
        const all = [
          ...groups,
          ...pending.map((row) => [
            row.actor as string,
            suggestedFor[row.actor] ?? "",
          ]),
        ];
        expect(precisionRecall(all)).toEqual({ precision: 1, recall: 1 });

        expect(yield* matcher.match(ORG)).toBe(0);
      })
  );

  test.effect(
    "a stale org is due again, and a failed lookup keeps what we knew and retries in a day",
    () =>
      Effect.gen(function* () {
        const db = yield* LedgerDatabase;
        const later = new Date(Date.now() + 31 * DAY_MS);
        const due = yield* dueOrgs(db, staleBefore(later));
        expect(due.map(({ orgId }) => orgId)).toContain(ORG);

        const scope = {
          ...wholeOrg(ORG),
          asOfSeq: yield* readWatermark(db, ORG),
        };
        const stored = yield* readProfiles(db, ORG);
        const seen = (yield* readKnownActors(db, scope)).filter(
          ({ actor }) => actor === "slack:user:T1:UAY"
        );
        const [row] = yield* refreshProfiles(ORG, seen, stored, later).pipe(
          Effect.provide(Layer.merge(FailingContacts, FailingPhotos))
        );
        const before = stored.find(
          ({ actor }) => actor === "slack:user:T1:UAY"
        );
        expect(row?.contact).toEqual(before?.contact ?? new Uint8Array());
        expect(row?.photo).toBe(before?.photo ?? null);
        expect(row?.photo).not.toBeNull();
        expect(row?.team).toBe(true);
        expect(row?.checkedAt.getTime()).toBe(later.getTime() - 29 * DAY_MS);

        yield* saveRoster(db, ORG, "linear", []);
        const known = yield* readKnownActors(db, scope);
        expect(known.map(({ actor }) => actor)).not.toContain(
          "linear:user:L-AY"
        );
      })
  );
});
