import { HttpApiBuilder } from "@effect/platform";
import { Array as Arr, Effect } from "effect";
import { LinkStore } from "../../links/store/link-store";
import type { IdentityJoin } from "../../schema/people-list";
import { EventStore } from "../../store/event-store";
import { Caller } from "../caller";
import { Directory } from "../directory";
import { LedgerApi } from "../ledger-api";
import {
  decideJoin,
  linkJoin,
  mergePeople,
  unlinkJoin,
} from "../services/identity-decisions";
import { makeKnown } from "../services/known-join";
import { peopleDirectory } from "../services/people-directory";
import { peopleNamed } from "../services/people-named";
import { asViewer } from "../services/viewer-of";

const byPerson = (joins: readonly IdentityJoin[]) =>
  Object.entries(Arr.groupBy(joins, (join) => join.personId)).map(
    ([, [first, ...rest]]) => ({
      personId: first.personId,
      actors: [first, ...rest].map(({ personId: _, ...actor }) => actor),
    })
  );

export const PeopleLive = HttpApiBuilder.group(
  LedgerApi,
  "people",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* LinkStore;
      const events = yield* EventStore;
      const directory = yield* Directory;
      const withStore = Effect.provideService(LinkStore, store);
      const known = makeKnown(store, events, directory);
      const everyone = Effect.flatMap(Caller, ({ orgId }) =>
        Effect.all(
          [
            directory.members(orgId),
            asViewer(store.identities({})),
            asViewer(events.actors()),
          ],
          { concurrency: "unbounded" }
        )
      ).pipe(
        Effect.map(([members, joins, seen]) =>
          peopleDirectory(members, joins, seen)
        )
      );
      return handlers
        .handle("find", ({ payload }) =>
          "name" in payload
            ? Effect.map(everyone, (found) => peopleNamed(found, payload.name))
            : asViewer(store.people(payload))
        )
        .handle("list", () =>
          asViewer(
            Effect.map(store.identities({}), (joins) => ({
              items: byPerson(joins),
            }))
          )
        )
        .handle("directory", () => everyone)
        .handle("suggestions", () =>
          asViewer(
            Effect.map(store.identities({ suggested: true }), (items) => ({
              items,
            }))
          )
        )
        .handle("decide", ({ payload }) =>
          Effect.flatMap(known.join(payload), (join) =>
            withStore(decideJoin(join))
          )
        )
        .handle("link", ({ payload }) =>
          Effect.flatMap(known.join(payload), (join) =>
            withStore(linkJoin(join))
          )
        )
        .handle("unlink", ({ payload }) =>
          Effect.flatMap(known.join(payload), (join) =>
            withStore(unlinkJoin(join))
          )
        )
        .handle("merge", ({ payload }) =>
          Effect.zipRight(
            known.people([payload.from, payload.into]),
            withStore(mergePeople(payload))
          )
        );
    })
);
