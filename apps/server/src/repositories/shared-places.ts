import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { Effect } from "effect";
import { makePlaceEvents } from "./shared-places/place-events";
import { makePlaceLookup } from "./shared-places/place-lookup";
import { makePlaceSeats } from "./shared-places/place-seats";
import { makePlaceTasks } from "./shared-places/place-tasks";
import { makePlaceTeams } from "./shared-places/place-teams";

export type {
  SharedHost,
  SharedPlace,
  SlackSeat,
} from "./shared-places/place-types";

export const makeSharedPlaces = Effect.gen(function* () {
  const store = { db: yield* Database, sealed: yield* SealedTables };
  return {
    ...makePlaceLookup(store),
    ...makePlaceSeats(store),
    ...makePlaceTeams(store),
    ...makePlaceTasks(store),
    ...makePlaceEvents(store),
  };
});
