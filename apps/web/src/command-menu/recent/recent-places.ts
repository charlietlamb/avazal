import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";
import {
  ChatTab,
  DocumentTab,
  HomeTab,
  SectionTab,
  SettingsTab,
  ThreadTab,
} from "@/tabs/store/tab-schema";

export const MAX_RECENT_PLACES = 8;

export const RecentPlace = Schema.Union(
  ChatTab,
  ThreadTab,
  DocumentTab,
  SectionTab,
  HomeTab,
  SettingsTab
);
export type RecentPlace = typeof RecentPlace.Type;

const EMPTY: readonly RecentPlace[] = [];
const recent = storedStore(
  "avazal:recent-places:v1",
  Schema.Array(RecentPlace),
  EMPTY
);

const samePlace = (a: RecentPlace, b: RecentPlace) =>
  a.id === b.id && JSON.stringify(a) === JSON.stringify(b);

export const withRecentPlace = (
  places: readonly RecentPlace[],
  place: RecentPlace
): readonly RecentPlace[] => {
  const first = places[0];
  if (first !== undefined && samePlace(first, place)) {
    return places;
  }
  return [place, ...places.filter((entry) => entry.id !== place.id)].slice(
    0,
    MAX_RECENT_PLACES
  );
};

export const recordRecentPlace = (place: RecentPlace) =>
  recent.set(withRecentPlace(recent.get(), place));

export const useRecentPlaces = () => useStore(recent);
