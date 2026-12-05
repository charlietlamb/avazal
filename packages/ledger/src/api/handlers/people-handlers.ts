import { HttpApiBuilder } from "@effect/platform";
import { Array as Arr, Effect } from "effect";
import { LinkStore } from "../../links/store/link-store";
import type { IdentityJoin } from "../../schema/people-list";
import { LedgerApi } from "../ledger-api";
import {
  decideJoin,
  linkJoin,
  mergePeople,
  unlinkJoin,
} from "../services/identity-decisions";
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
    Effect.map(LinkStore, (store) => {
      const withStore = Effect.provideService(LinkStore, store);
      return handlers
        .handle("find", ({ payload }) => asViewer(store.people(payload)))
        .handle("list", () =>
          asViewer(
            Effect.map(store.identities({}), (joins) => ({
              items: byPerson(joins),
            }))
          )
        )
        .handle("suggestions", () =>
          asViewer(
            Effect.map(store.identities({ suggested: true }), (items) => ({
              items,
            }))
          )
        )
        .handle("decide", ({ payload }) => withStore(decideJoin(payload)))
        .handle("link", ({ payload }) => withStore(linkJoin(payload)))
        .handle("unlink", ({ payload }) => withStore(unlinkJoin(payload)))
        .handle("merge", ({ payload }) => withStore(mergePeople(payload)));
    })
);
